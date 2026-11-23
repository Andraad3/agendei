-- Tarefa 6: ordem dos serviços na página pública, do mais reservado ao menos reservado.
-- O anon não lê bookings, então a função devolve só os ids em ordem: nenhuma contagem, cliente ou
-- horário sai daqui. Janela de 90 dias para trás e 14 à frente, sobre o índice gist (business_id, period).
create or replace function public.get_service_ranking(p_business_id uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(r.service_id order by r.total desc, r.service_id), '{}')
  from (
    select b.service_id, count(*) as total
    from public.bookings b
    where b.business_id = p_business_id
      and b.status in ('confirmed', 'completed')
      and b.period && tstzrange(now() - interval '90 days', now() + interval '14 days')
    group by b.service_id
  ) r;
$$;

revoke execute on function public.get_service_ranking(uuid) from public;
grant execute on function public.get_service_ranking(uuid) to agendei_anon;
