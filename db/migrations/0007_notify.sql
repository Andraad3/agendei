-- Tempo real (substitui o Supabase Realtime): cada mudança em bookings vira um NOTIFY no canal
-- `booking_changes`. O servidor Next escuta com LISTEN e repassa por SSE para a agenda do dono.
--
-- Só ids vão no payload (op, id, business_id): nunca dados de cliente. Quem recebe confere o
-- negócio e busca os dados pela sessão do dono (RLS), não pelo payload.

create or replace function public.notify_booking_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform pg_notify(
      'booking_changes',
      json_build_object('op', tg_op, 'id', old.id, 'business_id', old.business_id)::text
    );
  else
    perform pg_notify(
      'booking_changes',
      json_build_object('op', tg_op, 'id', new.id, 'business_id', new.business_id)::text
    );
  end if;
  return null;
end;
$$;

create trigger bookings_notify_change
  after insert or update or delete on public.bookings
  for each row execute function public.notify_booking_change();
