-- Reserva pública e disponibilidade (portada de supabase/migrations/20261110100200 e 20261111000000
-- e 20261111000300, com as mesmas regras e os mesmos hints).
--
-- Erros: SQLSTATE P0001 com `hint` estável, que lib/db/client.ts (pgHint) repassa ao app:
--   invalid_customer, invalid_start, invalid_business, invalid_service, invalid_staff,
--   staff_service_mismatch, min_notice, outside_working_hours, time_off, slot_taken,
--   invalid_range.
--
-- Concorrência: _check_booking_slot pega um advisory lock transacional por profissional. Duas
-- reservas concorrentes do mesmo profissional são serializadas e o buffer vale mesmo sob corrida.
-- A constraint bookings_no_overlap (0001) continua sendo a garantia final (23P01 -> slot_taken).

-- ---------------------------------------------------------------------------
-- _check_booking_slot: valida um horário e devolve o período (tstzrange) do atendimento.
-- p_exclude_booking_id: reserva que não conta no buffer (a própria, ao remarcar).
-- Interna: sem grant para papéis de app. Só funções security definer a chamam.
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
  -- Negócio
  select * into v_biz from public.businesses where id = p_business_id;
  if not found then
    raise exception 'negócio não encontrado'
      using errcode = 'P0001', hint = 'invalid_business';
  end if;

  -- Serviço ativo e do negócio
  select * into v_service
  from public.services
  where id = p_service_id and business_id = p_business_id and active;
  if not found then
    raise exception 'serviço indisponível'
      using errcode = 'P0001', hint = 'invalid_service';
  end if;

  -- Profissional ativo, do negócio, que faz o serviço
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

  -- Antecedência mínima (também cobre horários no passado)
  if p_start < now() + make_interval(mins => v_biz.min_notice_minutes) then
    raise exception 'horário precisa de pelo menos % minutos de antecedência',
      v_biz.min_notice_minutes
      using errcode = 'P0001', hint = 'min_notice';
  end if;

  -- Período e horário de funcionamento no fuso do negócio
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

  -- Bloqueios pontuais
  if exists (
    select 1 from public.time_off t
    where t.staff_id = p_staff_id and t.period && v_period
  ) then
    raise exception 'profissional indisponível neste horário (bloqueio)'
      using errcode = 'P0001', hint = 'time_off';
  end if;

  -- Buffer: o período expandido pelo buffer não pode tocar reservas confirmadas
  -- (a própria reserva, se houver, fica de fora).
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
  from public, agendei_anon, agendei_owner, agendei_worker;

-- ---------------------------------------------------------------------------
-- create_booking: reserva pública (anon) e também pelo painel (owner)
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
  -- Dados do cliente e instante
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

  -- Regras do horário (ver _check_booking_slot)
  v_period := public._check_booking_slot(p_business_id, p_service_id, p_staff_id, p_start, null);

  -- Inserção. A constraint bookings_no_overlap é a garantia final.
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
  to agendei_anon, agendei_owner;

-- ---------------------------------------------------------------------------
-- get_busy_intervals: agenda ocupada de um negócio numa faixa (sem dados de cliente).
-- Usada pela página pública para calcular a disponibilidade. Faixa limitada a 8 dias.
-- ---------------------------------------------------------------------------
create or replace function public.get_busy_intervals(
  p_business_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (
  staff_id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  kind text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_business_id is null or p_from is null or p_to is null
     or p_to <= p_from
     or p_to - p_from > interval '8 days' then
    raise exception 'intervalo inválido (máximo de 8 dias)'
      using errcode = 'P0001', hint = 'invalid_range';
  end if;

  return query
  select b.staff_id, lower(b.period), upper(b.period), 'booking'::text
  from public.bookings b
  where b.business_id = p_business_id
    and b.status = 'confirmed'
    and b.period && tstzrange(p_from, p_to, '[)')
  union all
  select t.staff_id, lower(t.period), upper(t.period), 'time_off'::text
  from public.time_off t
  join public.staff s on s.id = t.staff_id
  where s.business_id = p_business_id
    and t.period && tstzrange(p_from, p_to, '[)');
end;
$$;

revoke execute on function public.get_busy_intervals(uuid, timestamptz, timestamptz) from public;
grant execute on function public.get_busy_intervals(uuid, timestamptz, timestamptz)
  to agendei_anon, agendei_owner;
