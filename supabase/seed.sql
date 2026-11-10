-- Seed de demonstração (executado por `pnpm db:reset`).
--
-- Cria: um dono (demo@agendei.app), o negócio "barbearia-do-ze" (America/Sao_Paulo),
-- 2 profissionais, 3 serviços, vínculos, horário seg–sáb 09:00–18:00 e algumas reservas
-- futuras. Os IDs são fixos para que os testes e a demo sejam previsíveis.
-- Este seed escreve direto nas tabelas (como postgres), então não passa pela RPC.

-- Dono de demonstração em auth.users (login por magic link; a senha não é usada).
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values (
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated',
  'demo@agendei.app', '', now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"name":"Demo Agendei"}'::jsonb,
  now(), now(), '', '', '', ''
) on conflict (id) do nothing;

insert into public.businesses (id, owner_id, name, slug, timezone, min_notice_minutes, buffer_minutes, cancel_notice_minutes)
values (
  '10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  'Barbearia do Zé', 'barbearia-do-ze', 'America/Sao_Paulo', 60, 10, 120
) on conflict (id) do nothing;

insert into public.staff (id, business_id, name, email, active) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Zé', 'ze@example.com', true),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Carlos', 'carlos@example.com', true)
on conflict (id) do nothing;

insert into public.services (id, business_id, name, duration_minutes, price_cents, active) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Corte', 30, 4000, true),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Barba', 20, 2500, true),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Corte + barba', 50, 6000, true)
on conflict (id) do nothing;

-- Zé faz os três serviços; Carlos faz corte e barba.
insert into public.staff_services (staff_id, service_id) values
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002'),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003'),
  ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002')
on conflict do nothing;

-- Seg (1) a sáb (6), 09:00–18:00, para os dois profissionais.
insert into public.working_hours (staff_id, weekday, start_time, end_time)
select s.staff_id, d.weekday, time '09:00', time '18:00'
from (values
  ('20000000-0000-4000-8000-000000000001'::uuid),
  ('20000000-0000-4000-8000-000000000002'::uuid)
) as s(staff_id)
cross join generate_series(1, 6) as d(weekday)
where not exists (
  select 1 from public.working_hours wh
  where wh.staff_id = s.staff_id and wh.weekday = d.weekday
);

-- Reservas futuras (horário local do negócio, convertido para timestamptz).
-- Usa o próximo dia útil relativo à data atual do Brasil.
with base as (
  select (now() at time zone 'America/Sao_Paulo')::date as today
),
slots as (
  select * from (values
    ('20000000-0000-4000-8000-000000000001'::uuid, '30000000-0000-4000-8000-000000000001'::uuid, 2, time '10:00', 30, 'Marcos Silva', 'marcos@example.com', '+5511911110001'),
    ('20000000-0000-4000-8000-000000000001'::uuid, '30000000-0000-4000-8000-000000000003'::uuid, 2, time '11:00', 50, 'Paulo Souza', 'paulo@example.com', '+5511911110002'),
    ('20000000-0000-4000-8000-000000000002'::uuid, '30000000-0000-4000-8000-000000000002'::uuid, 3, time '14:00', 20, 'Rafael Lima', 'rafael@example.com', '+5511911110003'),
    ('20000000-0000-4000-8000-000000000001'::uuid, '30000000-0000-4000-8000-000000000001'::uuid, 5, time '15:30', 30, 'Lucas Alves', 'lucas@example.com', '+5511911110004')
  ) as v(staff_id, service_id, days_ahead, local_time, duration_minutes, customer_name, customer_email, customer_phone)
)
insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period)
select
  '10000000-0000-4000-8000-000000000001',
  sl.staff_id,
  sl.service_id,
  sl.customer_name,
  sl.customer_email,
  sl.customer_phone,
  tstzrange(
    ((b.today + sl.days_ahead) + sl.local_time) at time zone 'America/Sao_Paulo',
    ((b.today + sl.days_ahead) + sl.local_time + make_interval(mins => sl.duration_minutes)) at time zone 'America/Sao_Paulo',
    '[)'
  )
from slots sl
cross join base b
where not exists (
  select 1 from public.bookings x
  where x.customer_email = sl.customer_email and x.business_id = '10000000-0000-4000-8000-000000000001'
);
