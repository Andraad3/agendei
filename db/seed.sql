-- Seed de demonstração (executado por `pnpm db:reset` e `pnpm db:seed`).
--
-- Cria: um dono (demo@agendei.app, senha demo-local-123), o negócio "navalha-do-odair"
-- (Navalha do Odair, fictícia; America/Sao_Paulo), 3 profissionais com expediente e almoço
-- próprios, 4 serviços, vínculos e algumas reservas futuras. Os IDs são fixos para que os testes e a
-- demo sejam previsíveis. Este seed é só de dev; a demo completa (agenda relativa à data, imagens e
-- desempenho) é `pnpm seed:demo` (scripts/seed-demo.ts).
-- Este seed escreve direto nas tabelas (como postgres, o superusuário do migrador), então
-- não passa pela RPC. Ele é idempotente: rodar de novo não duplica nada.
--
-- Senha da demo: gerada com lib/auth/password.ts (argon2id). Para regerar o hash:
--   pnpm exec tsx -e 'import { hashPassword } from "./lib/auth/password"; hashPassword("NOVA-SENHA").then((h) => console.log(h))'
-- e troque o valor de password_hash abaixo.

-- Dono de demonstração (login por e-mail e senha).
insert into public.users (id, email, password_hash) values (
  '00000000-0000-4000-8000-000000000001',
  'demo@agendei.app',
  '$argon2id$v=19$m=19456,t=2,p=1$avdjf/OqCWKCrvi3V1P21A$HaTV19JazT0j8/AQdKpUecwJUr8GeMbwf/xyUExezJM'
) on conflict (id) do nothing;

insert into public.businesses (id, owner_id, name, slug, timezone, min_notice_minutes, buffer_minutes, cancel_notice_minutes, bio, whatsapp, instagram, address, accent_color)
values (
  '10000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  'Navalha do Odair', 'navalha-do-odair', 'America/Sao_Paulo', 60, 10, 120,
  'Corte na régua, barba na toalha quente e café passado na hora.', '5511900000000', 'navalha.do.odair.demo', 'Rua das Tipuanas, 412 - Vila Aurora, São Paulo, SP', 'orange'
) on conflict (id) do nothing;
-- Conta do profissional de demonstração (E1): o Odair entra em /profissional com
-- profissional@agendei.app / demo-local-123. O vínculo é direto (user_id), sem convite, só no seed.
insert into public.users (id, email, password_hash) values (
  '00000000-0000-4000-8000-000000000002',
  'profissional@agendei.app',
  '$argon2id$v=19$m=19456,t=2,p=1$avdjf/OqCWKCrvi3V1P21A$HaTV19JazT0j8/AQdKpUecwJUr8GeMbwf/xyUExezJM'
) on conflict (id) do nothing;

insert into public.staff (id, business_id, name, email, active, user_id) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Odair', 'profissional@agendei.app', true, '00000000-0000-4000-8000-000000000002'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Caíque', 'caique@demo.example.test', true, null),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Renan', 'renan@demo.example.test', true, null)
on conflict (id) do nothing;

insert into public.services (id, business_id, name, duration_minutes, price_cents, active) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Corte e barba', 70, 8500, true),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Corte na tesoura', 45, 5500, true),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Barba com toalha quente', 30, 4000, true),
  ('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Acerto do pezinho', 15, 2000, true)
on conflict (id) do nothing;

-- Odair faz os quatro; Caíque faz corte e acerto; Renan faz o corte e barba, a barba e o acerto.
insert into public.staff_services (staff_id, service_id) values
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002'),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003'),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000004'),
  ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002'),
  ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000004'),
  ('20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003'),
  ('20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000004')
on conflict do nothing;

-- Expediente com almoço diferente: Odair seg–sáb 09–12 e 13–18; Caíque ter–sáb 10–13h30 e 14h30–20;
-- Renan seg–sáb 08h30–12h30 e 13h30–17h30. Cada bloco é uma linha (o espaço entre eles é o almoço).
insert into public.working_hours (staff_id, weekday, start_time, end_time)
select h.staff_id, d.weekday, h.start_time, h.end_time
from (values
  ('20000000-0000-4000-8000-000000000001'::uuid, time '09:00', time '12:00'),
  ('20000000-0000-4000-8000-000000000001'::uuid, time '13:00', time '18:00'),
  ('20000000-0000-4000-8000-000000000002'::uuid, time '10:00', time '13:30'),
  ('20000000-0000-4000-8000-000000000002'::uuid, time '14:30', time '20:00'),
  ('20000000-0000-4000-8000-000000000003'::uuid, time '08:30', time '12:30'),
  ('20000000-0000-4000-8000-000000000003'::uuid, time '13:30', time '17:30')
) as h(staff_id, start_time, end_time)
cross join lateral (
  select generate_series(
    case when h.staff_id = '20000000-0000-4000-8000-000000000002'::uuid then 2 else 1 end,
    6
  ) as weekday
) d
where not exists (
  select 1 from public.working_hours wh
  where wh.staff_id = h.staff_id and wh.weekday = d.weekday and wh.start_time = h.start_time
);

-- Reservas futuras (horário local do negócio, convertido para timestamptz).
-- Relativas à data atual do Brasil.
with base as (
  select (now() at time zone 'America/Sao_Paulo')::date as today
),
slots as (
  select * from (values
    ('20000000-0000-4000-8000-000000000001'::uuid, '30000000-0000-4000-8000-000000000002'::uuid, 2, time '10:00', 45, 'Marcos Silva', 'marcos@demo.example.test', '+5511900000101'),
    ('20000000-0000-4000-8000-000000000001'::uuid, '30000000-0000-4000-8000-000000000001'::uuid, 2, time '14:00', 70, 'Paulo Souza', 'paulo@demo.example.test', '+5511900000102'),
    ('20000000-0000-4000-8000-000000000003'::uuid, '30000000-0000-4000-8000-000000000003'::uuid, 3, time '14:00', 30, 'Rafael Lima', 'rafael@demo.example.test', '+5511900000103'),
    ('20000000-0000-4000-8000-000000000002'::uuid, '30000000-0000-4000-8000-000000000002'::uuid, 5, time '15:30', 45, 'Lucas Alves', 'lucas@demo.example.test', '+5511900000104')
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
