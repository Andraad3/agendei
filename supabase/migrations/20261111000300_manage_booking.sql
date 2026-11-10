-- Cancelar e remarcar pelo cliente (T7). Ver docs/ESCOPO.md, funcionalidade 7.
--
-- Estrutura:
--   * public._check_booking_slot: todas as regras de um horário (serviço, profissional,
--     antecedência, expediente, bloqueios, buffer). Usada por create_booking e por
--     reschedule_booking, para que as regras não sejam copiadas. Interna: sem grant.
--   * create_booking: redefinida para usar o helper, sem mudar o comportamento (mesmos
--     hints, mesma ordem de checagens, mesmo lock).
--   * cancel_booking / reschedule_booking / get_booking_for_manage: chamadas pelo servidor
--     Next DEPOIS de verificar o token assinado (lib/booking-token.ts), com o service_role.
--     Conhecer o id da reserva não basta; quem executa é o servidor.
--
-- Erros: SQLSTATE P0001 com `hint` estável:
--   not_found, not_confirmed, cancel_notice (cancelar/remarcar), e os hints de
--   create_booking (slot_taken, min_notice, outside_working_hours, time_off, ...).
--
-- Jobs da remarcação: o lembrete pendente antigo sai; entram um lembrete com chave
--   send_reminder:<id>:<epoch do novo início> (se faltar mais de 24 h) e uma confirmação
--   com chave send_confirmation:<id>:<epoch> (payload rescheduled = true).
-- Cancelar remove os lembretes pendentes (send_reminder, com ou sem sufixo de epoch).

-- ---------------------------------------------------------------------------
-- _check_booking_slot: valida um horário e devolve o período (tstzrange) do atendimento.
-- p_exclude_booking_id: reserva que não conta no buffer (a própria, ao remarcar).
-- ---------------------------------------------------------------------------
create or replace function public._check_booking_slot(
  p_business_id uuid,
  p_service_id uuid,
  p_staff_id uuid,
  p_start timestamptz,
  p_exclude_booking_id uuid default null
)
returns tstzrange
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_biz public.businesses%rowtype;
  v_service public.services%rowtype;
  v_end timestamptz;
  v_period tstzrange;
  v_local_start timestamp;
  v_local_end timestamp;
begin
  -- 2. Negócio
  select * into v_biz from public.businesses where id = p_business_id;
  if not found then
    raise exception 'negócio não encontrado'
      using errcode = 'P0001', hint = 'invalid_business';
  end if;

  -- 3. Serviço ativo e do negócio
  select * into v_service
  from public.services
  where id = p_service_id and business_id = p_business_id and active;
  if not found then
    raise exception 'serviço indisponível'
      using errcode = 'P0001', hint = 'invalid_service';
  end if;

  -- 4. Profissional ativo, do negócio, que faz o serviço
  if not exists (
    select 1 from public.staff st
    where st.id = p_staff_id and st.business_id = p_business_id and st.active
  ) then
    raise exception 'profissional indisponível'
      using errcode = 'P0001', hint = 'invalid_staff';
  end if;

  if not exists (
    select 1 from public.staff_services ss
    where ss.staff_id = p_staff_id and ss.service_id = p_service_id
  ) then
    raise exception 'este profissional não realiza este serviço'
      using errcode = 'P0001', hint = 'staff_service_mismatch';
  end if;

  -- 5. Antecedência mínima (também cobre horários no passado)
  if p_start < now() + make_interval(mins => v_biz.min_notice_minutes) then
    raise exception 'horário precisa de pelo menos % minutos de antecedência',
      v_biz.min_notice_minutes
      using errcode = 'P0001', hint = 'min_notice';
  end if;

  -- 6. Período e horário de funcionamento no fuso do negócio
  v_end := p_start + make_interval(mins => v_service.duration_minutes);
  v_period := tstzrange(p_start, v_end, '[)');

  v_local_start := p_start at time zone v_biz.timezone;
  v_local_end := v_end at time zone v_biz.timezone;

  -- o atendimento precisa caber no mesmo dia local (working_hours é por dia)
  if v_local_start::date <> v_local_end::date then
    raise exception 'horário fora do funcionamento do profissional'
      using errcode = 'P0001', hint = 'outside_working_hours';
  end if;

  -- serializa reservas do mesmo profissional até o fim da transação
  perform pg_advisory_xact_lock(hashtextextended(p_staff_id::text, 0));

  if not exists (
    select 1 from public.working_hours wh
    where wh.staff_id = p_staff_id
      and wh.weekday = extract(dow from v_local_start)::smallint
      and wh.start_time <= v_local_start::time
      and v_local_end::time <= wh.end_time
  ) then
    raise exception 'horário fora do funcionamento do profissional'
      using errcode = 'P0001', hint = 'outside_working_hours';
  end if;

  -- 7. Bloqueios pontuais
  if exists (
    select 1 from public.time_off t
    where t.staff_id = p_staff_id and t.period && v_period
  ) then
    raise exception 'profissional indisponível neste horário (bloqueio)'
      using errcode = 'P0001', hint = 'time_off';
  end if;

  -- 8. Buffer: o período expandido pelo buffer não pode tocar reservas confirmadas
  --    (a própria reserva, se houver, fica de fora).
  if exists (
    select 1 from public.bookings b
    where b.staff_id = p_staff_id
      and b.status = 'confirmed'
      and b.id is distinct from p_exclude_booking_id
      and b.period && tstzrange(
        lower(v_period) - make_interval(mins => v_biz.buffer_minutes),
        upper(v_period) + make_interval(mins => v_biz.buffer_minutes),
        '[)')
  ) then
    raise exception 'horário acabou de ser ocupado'
      using errcode = 'P0001', hint = 'slot_taken';
  end if;

  return v_period;
end;
$$;

revoke execute on function public._check_booking_slot(uuid, uuid, uuid, timestamptz, uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- create_booking (redefinida: mesmo contrato da T1, validações no helper)
-- ---------------------------------------------------------------------------
create or replace function public.create_booking(
  p_business_id uuid,
  p_service_id uuid,
  p_staff_id uuid,
  p_start timestamptz,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period tstzrange;
  v_booking public.bookings%rowtype;
begin
  -- 1. Dados do cliente e instante
  if p_customer_name is null or length(trim(p_customer_name)) = 0
     or p_customer_email is null or lower(trim(p_customer_email)) !~ '^[^@\s]+@[^@\s]+$'
     or p_customer_phone is null or length(trim(p_customer_phone)) = 0 then
    raise exception 'dados do cliente inválidos'
      using errcode = 'P0001', hint = 'invalid_customer';
  end if;

  if p_start is null then
    raise exception 'horário inválido'
      using errcode = 'P0001', hint = 'invalid_start';
  end if;

  -- 2-8. Regras do horário (ver _check_booking_slot)
  v_period := public._check_booking_slot(p_business_id, p_service_id, p_staff_id, p_start, null);

  -- 9. Inserção. A constraint bookings_no_overlap é a garantia final.
  begin
    insert into public.bookings (
      business_id, staff_id, service_id,
      customer_name, customer_email, customer_phone, period
    )
    values (
      p_business_id, p_staff_id, p_service_id,
      trim(p_customer_name), lower(trim(p_customer_email)), trim(p_customer_phone), v_period
    )
    returning * into v_booking;
  exception
    when exclusion_violation then
      raise exception 'horário acabou de ser ocupado'
        using errcode = 'P0001', hint = 'slot_taken';
  end;

  return v_booking;
end;
$$;

revoke execute on function public.create_booking(uuid, uuid, uuid, timestamptz, text, text, text)
  from public;
grant execute on function public.create_booking(uuid, uuid, uuid, timestamptz, text, text, text)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- cancel_booking
-- ---------------------------------------------------------------------------
create or replace function public.cancel_booking(p_booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_notice integer;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'reserva não encontrada'
      using errcode = 'P0001', hint = 'not_found';
  end if;

  if v_booking.status <> 'confirmed' then
    raise exception 'reserva não está confirmada'
      using errcode = 'P0001', hint = 'not_confirmed';
  end if;

  select cancel_notice_minutes into v_notice
  from public.businesses where id = v_booking.business_id;

  if now() > lower(v_booking.period) - make_interval(mins => v_notice) then
    raise exception 'o prazo para cancelar terminou'
      using errcode = 'P0001', hint = 'cancel_notice';
  end if;

  update public.bookings
     set status = 'cancelled'
   where id = p_booking_id
  returning * into v_booking;

  -- Lembretes ainda não enviados (com ou sem o sufixo de remarcação) não devem sair.
  -- Jobs já concluídos ficam como estão (histórico).
  delete from public.jobs
   where type = 'send_reminder'
     and done_at is null
     and (idempotency_key = 'send_reminder:' || p_booking_id::text
          or starts_with(idempotency_key, 'send_reminder:' || p_booking_id::text || ':'));

  return v_booking;
end;
$$;

-- ---------------------------------------------------------------------------
-- reschedule_booking
-- ---------------------------------------------------------------------------
create or replace function public.reschedule_booking(
  p_booking_id uuid,
  p_new_start timestamptz,
  p_new_staff_id uuid default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.bookings%rowtype;
  v_notice integer;
  v_staff uuid;
  v_key_old bigint;
  v_key_new bigint;
  v_period tstzrange;
  v_new public.bookings%rowtype;
  v_epoch text;
  v_starts_at text;
  v_reminder_at timestamptz;
begin
  if p_new_start is null then
    raise exception 'horário inválido'
      using errcode = 'P0001', hint = 'invalid_start';
  end if;

  select * into v_old from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'reserva não encontrada'
      using errcode = 'P0001', hint = 'not_found';
  end if;

  if v_old.status <> 'confirmed' then
    raise exception 'reserva não está confirmada'
      using errcode = 'P0001', hint = 'not_confirmed';
  end if;

  -- O prazo é contado a partir do horário ANTIGO (o que o cliente está largando).
  select cancel_notice_minutes into v_notice
  from public.businesses where id = v_old.business_id;

  if now() > lower(v_old.period) - make_interval(mins => v_notice) then
    raise exception 'o prazo para remarcar terminou'
      using errcode = 'P0001', hint = 'cancel_notice';
  end if;

  v_staff := coalesce(p_new_staff_id, v_old.staff_id);

  -- Trava os profissionais envolvidos em ordem estável (evita deadlock entre
  -- remarcações cruzadas). O helper trava de novo o profissional novo; é reentrante.
  v_key_old := hashtextextended(v_old.staff_id::text, 0);
  v_key_new := hashtextextended(v_staff::text, 0);
  perform pg_advisory_xact_lock(least(v_key_old, v_key_new));
  if v_key_old <> v_key_new then
    perform pg_advisory_xact_lock(greatest(v_key_old, v_key_new));
  end if;

  v_period := public._check_booking_slot(
    v_old.business_id, v_old.service_id, v_staff, p_new_start, p_booking_id
  );

  begin
    update public.bookings
       set period = v_period,
           staff_id = v_staff
     where id = p_booking_id
    returning * into v_new;
  exception
    when exclusion_violation then
      raise exception 'horário acabou de ser ocupado'
        using errcode = 'P0001', hint = 'slot_taken';
  end;

  -- Jobs: o lembrete do horário antigo sai; o novo entra com chave nova (por horário).
  delete from public.jobs
   where type = 'send_reminder'
     and done_at is null
     and (idempotency_key = 'send_reminder:' || p_booking_id::text
          or starts_with(idempotency_key, 'send_reminder:' || p_booking_id::text || ':'));

  v_epoch := floor(extract(epoch from lower(v_period)))::bigint::text;
  -- starts_at no payload: ISO em UTC com milissegundos (o handler compara com a reserva).
  v_starts_at := to_char(
    date_trunc('milliseconds', lower(v_period)) at time zone 'UTC',
    'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
  );

  insert into public.jobs (type, payload, run_at, idempotency_key)
  values (
    'send_confirmation',
    jsonb_build_object(
      'booking_id', p_booking_id,
      'rescheduled', true,
      'starts_at', v_starts_at
    ),
    now(),
    'send_confirmation:' || p_booking_id::text || ':' || v_epoch
  )
  on conflict (idempotency_key) do nothing;

  v_reminder_at := lower(v_period) - interval '24 hours';
  if v_reminder_at > now() then
    insert into public.jobs (type, payload, run_at, idempotency_key)
    values (
      'send_reminder',
      jsonb_build_object(
        'booking_id', p_booking_id,
        'starts_at', v_starts_at
      ),
      v_reminder_at,
      'send_reminder:' || p_booking_id::text || ':' || v_epoch
    )
    on conflict (idempotency_key) do nothing;
  end if;

  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- get_booking_for_manage: o que a tela /reserva/[token] precisa (sem dados de contato)
-- ---------------------------------------------------------------------------
-- drop antes do create: mudar as colunas do retorno exige recriar a função.
drop function if exists public.get_booking_for_manage(uuid);

create function public.get_booking_for_manage(p_booking_id uuid)
returns table (
  booking_id uuid,
  business_id uuid,
  status public.booking_status,
  starts_at timestamptz,
  ends_at timestamptz,
  customer_first_name text,
  business_name text,
  business_slug text,
  business_timezone text,
  cancel_notice_minutes integer,
  service_id uuid,
  service_name text,
  service_duration_minutes integer,
  staff_id uuid,
  staff_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    b.id,
    b.business_id,
    b.status,
    lower(b.period),
    upper(b.period),
    split_part(trim(b.customer_name), ' ', 1),
    biz.name,
    biz.slug,
    biz.timezone,
    biz.cancel_notice_minutes,
    s.id,
    s.name,
    s.duration_minutes,
    st.id,
    st.name
  from public.bookings b
  join public.businesses biz on biz.id = b.business_id
  join public.services s on s.id = b.service_id
  join public.staff st on st.id = b.staff_id
  where b.id = p_booking_id;
$$;

-- ---------------------------------------------------------------------------
-- Permissões: só o service_role (servidor, depois de verificar o token)
-- ---------------------------------------------------------------------------
revoke execute on function public.cancel_booking(uuid) from public, anon, authenticated;
grant execute on function public.cancel_booking(uuid) to service_role;

revoke execute on function public.reschedule_booking(uuid, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.reschedule_booking(uuid, timestamptz, uuid) to service_role;

revoke execute on function public.get_booking_for_manage(uuid) from public, anon, authenticated;
grant execute on function public.get_booking_for_manage(uuid) to service_role;
