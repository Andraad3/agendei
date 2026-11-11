-- Cancelar e remarcar pelo cliente (portada de supabase/migrations/20261111000300_manage_booking.sql).
--
-- cancel_booking / reschedule_booking / get_booking_for_manage são chamadas pelo servidor
-- (agendei_worker) DEPOIS de verificar o token assinado (lib/booking-token.ts). Conhecer o id da
-- reserva não basta; quem executa é o servidor. Todas são security definer.
--
-- Erros: SQLSTATE P0001 com `hint`: not_found, not_confirmed, cancel_notice, e os de create_booking.
--
-- Jobs da remarcação: o lembrete pendente antigo sai; entram um lembrete com chave
--   send_reminder:<id>:<epoch do novo início> (se faltar mais de 24 h) e uma confirmação
--   com chave send_confirmation:<id>:<epoch> (payload rescheduled = true).
-- Cancelar remove os lembretes pendentes (send_reminder, com ou sem sufixo de epoch).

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

  -- Trava os profissionais envolvidos em ordem estável (evita deadlock entre remarcações cruzadas).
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
-- get_booking_for_manage: o que a tela de cancelar/remarcar precisa (sem dados de contato)
-- ---------------------------------------------------------------------------
create or replace function public.get_booking_for_manage(p_booking_id uuid)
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
-- Permissões: só agendei_worker (servidor, depois de verificar o token)
-- ---------------------------------------------------------------------------
revoke execute on function public.cancel_booking(uuid) from public, agendei_anon, agendei_owner;
grant execute on function public.cancel_booking(uuid) to agendei_worker;

revoke execute on function public.reschedule_booking(uuid, timestamptz, uuid) from public, agendei_anon, agendei_owner;
grant execute on function public.reschedule_booking(uuid, timestamptz, uuid) to agendei_worker;

revoke execute on function public.get_booking_for_manage(uuid) from public, agendei_anon, agendei_owner;
grant execute on function public.get_booking_for_manage(uuid) to agendei_worker;
