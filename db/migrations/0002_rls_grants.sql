-- Row Level Security e grants por papel (equivalente às políticas do Supabase, sem auth.uid()).
--
--   agendei_owner (painel): CRUD apenas nos dados dos próprios negócios, com
--                           app.current_user_id() no lugar de auth.uid().
--   agendei_anon (página pública): SELECT limitado a negócio, serviços/profissionais ativos,
--                           vínculos e horários. Sem bookings, time_off, jobs, users, sessions.
--   agendei_worker (fila): jobs completos; leitura do que os e-mails precisam; as funções
--                           de cancelar/remarcar rodam como dono (security definer).
--
-- Quem executa de verdade é `agendei_app` com SET LOCAL ROLE (lib/db/client.ts). Sem SET ROLE,
-- agendei_app não tem nenhum privilégio: falha fechada.
--
-- Decisão sobre staff.email e businesses.owner_id: anon recebe GRANT de coluna sem essas colunas.
-- Decisão sobre users.password_hash e sessions: nenhum papel de app lê; só funções security definer.

-- ---------------------------------------------------------------------------
-- Identidade da transação
-- ---------------------------------------------------------------------------
-- app.user_id é definido com set_config(..., true) por lib/db/client.ts (withOwner). Vazio = ninguém.
create schema if not exists app;

create or replace function app.current_user_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('app.user_id', true), '')::uuid;
$$;

grant execute on function app.current_user_id() to agendei_anon, agendei_owner, agendei_worker;

-- ---------------------------------------------------------------------------
-- Funções auxiliares das policies do dono (security definer: leem sem depender do RLS do chamador)
-- ---------------------------------------------------------------------------
create or replace function public.is_business_owner(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.businesses b
    where b.id = p_business_id
      and b.owner_id = app.current_user_id()
  );
$$;

create or replace function public.is_staff_owner(p_staff_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff s
    join public.businesses b on b.id = s.business_id
    where s.id = p_staff_id
      and b.owner_id = app.current_user_id()
  );
$$;

revoke execute on function public.is_business_owner(uuid) from public, agendei_anon;
revoke execute on function public.is_staff_owner(uuid) from public, agendei_anon;
grant execute on function public.is_business_owner(uuid) to agendei_owner;
grant execute on function public.is_staff_owner(uuid) to agendei_owner;

-- ---------------------------------------------------------------------------
-- RLS em todas as tabelas (sem FORCE: o dono das tabelas, postgres, segue com bypass)
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.businesses enable row level security;
alter table public.staff enable row level security;
alter table public.services enable row level security;
alter table public.staff_services enable row level security;
alter table public.working_hours enable row level security;
alter table public.time_off enable row level security;
alter table public.bookings enable row level security;
alter table public.jobs enable row level security;

-- ---------------------------------------------------------------------------
-- Grants: começa do zero e libera só o necessário
-- ---------------------------------------------------------------------------
revoke all on public.users, public.sessions, public.businesses, public.staff, public.services,
  public.staff_services, public.working_hours, public.time_off, public.bookings, public.jobs
  from public, agendei_anon, agendei_owner, agendei_worker;

-- anon: sem owner_id em businesses; sem email em staff.
grant select (id, name, slug, timezone, min_notice_minutes, buffer_minutes, cancel_notice_minutes)
  on public.businesses to agendei_anon;
grant select (id, business_id, name, active) on public.staff to agendei_anon;
grant select on public.services, public.staff_services, public.working_hours to agendei_anon;

-- owner: as policies limitam as linhas. users: só id e e-mail (nunca password_hash).
grant select (id, email) on public.users to agendei_owner;
grant select, insert, update, delete on
  public.businesses, public.staff, public.services, public.staff_services,
  public.working_hours, public.time_off, public.bookings
  to agendei_owner;

-- worker: fila completa e leitura do que os handlers de e-mail precisam.
-- (cancelar e remarcar entram como security definer, então não precisam de grant de escrita aqui)
grant select, insert, update, delete on public.jobs to agendei_worker;
grant select on public.businesses, public.staff, public.services, public.bookings to agendei_worker;

-- ---------------------------------------------------------------------------
-- Policies do dono (agendei_owner)
-- ---------------------------------------------------------------------------
create policy users_owner_self on public.users
  for select to agendei_owner
  using (id = app.current_user_id());

create policy businesses_owner_all on public.businesses
  for all to agendei_owner
  using (owner_id = app.current_user_id())
  with check (owner_id = app.current_user_id());

create policy staff_owner_all on public.staff
  for all to agendei_owner
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy services_owner_all on public.services
  for all to agendei_owner
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy bookings_owner_all on public.bookings
  for all to agendei_owner
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy working_hours_owner_all on public.working_hours
  for all to agendei_owner
  using (public.is_staff_owner(staff_id))
  with check (public.is_staff_owner(staff_id));

create policy time_off_owner_all on public.time_off
  for all to agendei_owner
  using (public.is_staff_owner(staff_id))
  with check (public.is_staff_owner(staff_id));

create policy staff_services_owner_all on public.staff_services
  for all to agendei_owner
  using (public.is_staff_owner(staff_id))
  with check (
    public.is_staff_owner(staff_id)
    and exists (
      select 1
      from public.services sv
      join public.staff st on st.business_id = sv.business_id
      where sv.id = service_id
        and st.id = staff_id
    )
  );

-- ---------------------------------------------------------------------------
-- Policies públicas (agendei_anon)
-- ---------------------------------------------------------------------------
create policy businesses_public_read on public.businesses
  for select to agendei_anon
  using (true);

create policy staff_public_read on public.staff
  for select to agendei_anon
  using (active);

create policy services_public_read on public.services
  for select to agendei_anon
  using (active);

create policy staff_services_public_read on public.staff_services
  for select to agendei_anon
  using (
    exists (select 1 from public.staff s where s.id = staff_id and s.active)
    and exists (select 1 from public.services sv where sv.id = service_id and sv.active)
  );

create policy working_hours_public_read on public.working_hours
  for select to agendei_anon
  using (exists (select 1 from public.staff s where s.id = staff_id and s.active));

-- ---------------------------------------------------------------------------
-- Policies do worker (agendei_worker): leitura para os e-mails, fila completa
-- ---------------------------------------------------------------------------
create policy businesses_worker_read on public.businesses
  for select to agendei_worker using (true);

create policy staff_worker_read on public.staff
  for select to agendei_worker using (true);

create policy services_worker_read on public.services
  for select to agendei_worker using (true);

create policy bookings_worker_read on public.bookings
  for select to agendei_worker using (true);

create policy jobs_worker_all on public.jobs
  for all to agendei_worker using (true) with check (true);
