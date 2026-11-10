-- Row Level Security e grants por papel.
--
--   authenticated (dono): CRUD apenas nos dados dos próprios negócios.
--   anon (página pública): SELECT limitado a negócio, serviços/profissionais ativos,
--                          vínculos e horários. Sem bookings, time_off e jobs.
--   service_role: bypass de RLS (usado pelo worker de jobs e pelos testes).
--
-- Decisão sobre staff.email: o anon recebe GRANT de coluna sem `email`, então a
-- página pública não consegue ler o e-mail do profissional (nem com SELECT *, que
-- falha por permissão de coluna). O dono lê o e-mail pela policy de dono.
-- A mesma restrição de coluna vale para businesses.owner_id.

-- ---------------------------------------------------------------------------
-- Funções auxiliares (security definer: leem sem depender do RLS do chamador)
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
      and b.owner_id = (select auth.uid())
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
      and b.owner_id = (select auth.uid())
  );
$$;

revoke execute on function public.is_business_owner(uuid) from public, anon;
revoke execute on function public.is_staff_owner(uuid) from public, anon;
grant execute on function public.is_business_owner(uuid) to authenticated;
grant execute on function public.is_staff_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Habilita RLS em todas as tabelas (sem FORCE: o dono da tabela, postgres, segue com bypass)
-- ---------------------------------------------------------------------------
alter table public.businesses enable row level security;
alter table public.staff enable row level security;
alter table public.services enable row level security;
alter table public.staff_services enable row level security;
alter table public.working_hours enable row level security;
alter table public.time_off enable row level security;
alter table public.bookings enable row level security;
alter table public.jobs enable row level security;

-- ---------------------------------------------------------------------------
-- Grants: começa do zero para anon/authenticated e libera só o necessário.
-- (O Supabase concede tudo por padrão nas tabelas do schema public.)
-- ---------------------------------------------------------------------------
revoke all on public.businesses, public.staff, public.services, public.staff_services,
  public.working_hours, public.time_off, public.bookings, public.jobs
  from anon, authenticated;

-- anon: sem owner_id em businesses; sem email em staff.
grant select (id, name, slug, timezone, min_notice_minutes, buffer_minutes, cancel_notice_minutes)
  on public.businesses to anon;
grant select (id, business_id, name, active) on public.staff to anon;
grant select on public.services, public.staff_services, public.working_hours to anon;

-- authenticated: as policies de dono limitam as linhas.
grant select, insert, update, delete on
  public.businesses, public.staff, public.services, public.staff_services,
  public.working_hours, public.time_off, public.bookings
  to authenticated;

-- jobs: só service_role (sem grant para anon/authenticated).
grant all on public.jobs to service_role;

-- ---------------------------------------------------------------------------
-- Policies do dono (authenticated)
-- ---------------------------------------------------------------------------
create policy businesses_owner_all on public.businesses
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy staff_owner_all on public.staff
  for all to authenticated
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy services_owner_all on public.services
  for all to authenticated
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy bookings_owner_all on public.bookings
  for all to authenticated
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy working_hours_owner_all on public.working_hours
  for all to authenticated
  using (public.is_staff_owner(staff_id))
  with check (public.is_staff_owner(staff_id));

create policy time_off_owner_all on public.time_off
  for all to authenticated
  using (public.is_staff_owner(staff_id))
  with check (public.is_staff_owner(staff_id));

create policy staff_services_owner_all on public.staff_services
  for all to authenticated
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

-- jobs: sem policies. Com RLS habilitado e sem grants, anon/authenticated não acessam.

-- ---------------------------------------------------------------------------
-- Policies públicas (anon)
-- ---------------------------------------------------------------------------
create policy businesses_public_read on public.businesses
  for select to anon
  using (true);

create policy staff_public_read on public.staff
  for select to anon
  using (active);

create policy services_public_read on public.services
  for select to anon
  using (active);

create policy staff_services_public_read on public.staff_services
  for select to anon
  using (
    exists (select 1 from public.staff s where s.id = staff_id and s.active)
    and exists (select 1 from public.services sv where sv.id = service_id and sv.active)
  );

create policy working_hours_public_read on public.working_hours
  for select to anon
  using (exists (select 1 from public.staff s where s.id = staff_id and s.active));
