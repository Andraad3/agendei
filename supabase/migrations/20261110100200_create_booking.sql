-- RPC de reserva pública (T1). Chamada pelo cliente anônimo na página do negócio.
--
-- Decisão sobre buffer_minutes:
--   * A coluna bookings.period guarda só o atendimento, sem o buffer.
--   * O buffer é checado aqui: o período novo, expandido em buffer_minutes para os dois
--     lados, não pode tocar nenhuma reserva confirmada do mesmo profissional.
--   * Como a constraint bookings_no_overlap não enxerga o buffer, a RPC pega um advisory
--     lock transacional por profissional antes das checagens. Assim, duas reservas
--     concorrentes para o mesmo profissional são serializadas e o buffer também vale
--     sob corrida. A constraint continua como garantia final contra sobreposição
--     (exclusion_violation, SQLSTATE 23P01), caso algo escape do lock.
--
-- Erros: SQLSTATE P0001 com `hint` estável para o cliente tratar:
--   invalid_business, invalid_service, invalid_staff, staff_service_mismatch,
--   invalid_customer, invalid_start, min_notice, outside_working_hours,
--   time_off, slot_taken.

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
  v_biz public.businesses%rowtype;
  v_service public.services%rowtype;
  v_end timestamptz;
  v_period tstzrange;
  v_local_start timestamp;
  v_local_end timestamp;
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

  -- serializa reservas do mesmo profissional até o fim da transação (ver cabeçalho)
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

  -- 8. Sobreposição com buffer: o período novo, expandido pelo buffer, não pode tocar
  --    reservas confirmadas. Com a expansão dos dois lados, o intervalo entre
  --    atendimentos consecutivos é sempre >= buffer_minutes.
  if exists (
    select 1 from public.bookings b
    where b.staff_id = p_staff_id
      and b.status = 'confirmed'
      and b.period && tstzrange(
        lower(v_period) - make_interval(mins => v_biz.buffer_minutes),
        upper(v_period) + make_interval(mins => v_biz.buffer_minutes),
        '[)')
  ) then
    raise exception 'horário acabou de ser ocupado'
      using errcode = 'P0001', hint = 'slot_taken';
  end if;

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
