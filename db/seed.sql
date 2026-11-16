-- Seed de demonstração (executado por `pnpm db:reset` e `pnpm db:seed`).
--
-- Cria: um dono (demo@agendei.app, senha demo-local-123), o negócio "barbearia-do-ze"
-- (America/Sao_Paulo), 2 profissionais, 3 serviços, vínculos, horário seg–sáb 09:00–18:00 e
-- algumas reservas futuras. Os IDs são fixos para que os testes e a demo sejam previsíveis.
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
  'Barbearia do Zé', 'barbearia-do-ze', 'America/Sao_Paulo', 60, 10, 120,
  'Cortes clássicos e barba bem feita. Agende seu horário com a gente!', '5511900000000', 'barbeariadoze', 'Rua da Barbearia, 123 - São Paulo, SP', 'blue'
) on conflict (id) do nothing;
-- Conta do profissional de demonstração (E1): o Zé entra em /profissional com
-- profissional@agendei.app / demo-local-123. O vínculo é direto (user_id), sem convite, só no seed.
insert into public.users (id, email, password_hash) values (
  '00000000-0000-4000-8000-000000000002',
  'profissional@agendei.app',
  '$argon2id$v=19$m=19456,t=2,p=1$avdjf/OqCWKCrvi3V1P21A$HaTV19JazT0j8/AQdKpUecwJUr8GeMbwf/xyUExezJM'
) on conflict (id) do nothing;

insert into public.staff (id, business_id, name, email, active, user_id) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Zé', 'profissional@agendei.app', true, '00000000-0000-4000-8000-000000000002'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Carlos', 'carlos@example.com', true, null)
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
