-- Intervalos ocupados de um negócio em uma faixa de tempo (T2).
--
-- Usada pela página pública (anon) para calcular a disponibilidade. Devolve só
-- profissional, instantes e tipo: NUNCA dados de cliente (nome, e-mail, telefone).
-- security definer: lê bookings/time_off sem depender do RLS do chamador; por isso a
-- faixa pedida é limitada, para não virar um vazamento em massa da agenda.
--
-- Regras (mesmas de create_booking, ver 20261110100200_create_booking.sql):
--   * bookings: só status 'confirmed'.
--   * time_off: sem buffer (o buffer é aplicado pelo cliente da função de disponibilidade).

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

revoke execute on function public.get_busy_intervals(uuid, timestamptz, timestamptz)
  from public;
grant execute on function public.get_busy_intervals(uuid, timestamptz, timestamptz)
  to anon, authenticated;
