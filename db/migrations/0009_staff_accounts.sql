-- E1: contas de profissional (painel próprio em /profissional).
--
-- Modelo:
--   * staff.user_id liga o profissional a uma conta (users). Um usuário é profissional de no
--     máximo um negócio (unique). Só as funções de convite gravam essa coluna.
--   * staff_invites guarda só o sha256 (hex, 64 caracteres) do token do convite. Nenhum papel de
--     app lê ou grava a tabela: tudo passa por funções security definer.
--   * agendei_staff (NOLOGIN) é o papel do profissional. Só enxerga o próprio cadastro, o próprio
--     negócio (colunas que a página usa), os serviços do negócio (nome e duração), as PRÓPRIAS
--     reservas (sem e-mail do cliente), os próprios horários e os próprios bloqueios.
--
-- Isolamento: as policies são `to agendei_staff` e comparam com app.current_staff_id(), que é o
-- staff.id ligado a app.current_user_id() e ativo. Sem vínculo, a função devolve null e nada passa.

-- ---------------------------------------------------------------------------
-- Papel
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select from pg_roles where rolname = 'agendei_staff') then
    create role agendei_staff nologin;
  end if;
end;
$$;

grant agendei_staff to agendei_app;
grant usage on schema public, app to agendei_staff;

-- ---------------------------------------------------------------------------
-- Vínculo e convites
-- ---------------------------------------------------------------------------
alter table public.staff
  add column user_id uuid unique references public.users (id) on delete set null;

create table public.staff_invites (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  -- sha256 do token em hex (64 caracteres). O token em claro nunca vai para o banco.
  token_hash text not null unique check (length(token_hash) = 64),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index staff_invites_staff_id_idx on public.staff_invites (staff_id);

alter table public.staff_invites enable row level security;
revoke all on public.staff_invites
  from public, agendei_anon, agendei_owner, agendei_worker, agendei_staff;

-- O dono não pode vincular uma conta direto (sem o convite e a checagem de e-mail): a coluna
-- user_id sai do alcance dele. Insert e update ficam por coluna, com as colunas que o painel usa.
revoke insert, update on public.staff from agendei_owner;
grant insert (business_id, name, email, active) on public.staff to agendei_owner;
grant update (name, email, active) on public.staff to agendei_owner;

-- ---------------------------------------------------------------------------
-- app.current_staff_id(): o profissional da sessão (null se não há vínculo ativo)
-- ---------------------------------------------------------------------------
create or replace function app.current_staff_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.staff s
  where s.user_id = app.current_user_id()
    and s.active
  limit 1;
$$;

revoke execute on function app.current_staff_id() from public;
grant execute on function app.current_staff_id() to agendei_staff;
grant execute on function app.current_user_id() to agendei_staff;

-- ---------------------------------------------------------------------------
-- Grants e policies do profissional (agendei_staff)
-- ---------------------------------------------------------------------------
-- staff: a própria linha (sem user_id).
grant select (id, business_id, name, email, active) on public.staff to agendei_staff;
create policy staff_self_read on public.staff
  for select to agendei_staff
  using (id = app.current_staff_id());

-- businesses: o próprio negócio, só as colunas da página. Sem owner_id.
grant select (id, name, slug, timezone, accent_color) on public.businesses to agendei_staff;
create policy businesses_staff_read on public.businesses
  for select to agendei_staff
  using (exists (
    select 1 from public.staff s
    where s.id = app.current_staff_id() and s.business_id = public.businesses.id
  ));

-- services: nome e duração dos serviços do próprio negócio.
grant select (id, business_id, name, duration_minutes) on public.services to agendei_staff;
create policy services_staff_read on public.services
  for select to agendei_staff
  using (exists (
    select 1 from public.staff s
    where s.id = app.current_staff_id() and s.business_id = public.services.business_id
  ));

-- bookings: só as reservas do próprio profissional, sem customer_email. Nenhuma escrita.
grant select (id, business_id, staff_id, service_id, customer_name, customer_phone, period, status)
  on public.bookings to agendei_staff;
create policy bookings_staff_read on public.bookings
  for select to agendei_staff
  using (staff_id = app.current_staff_id());

-- working_hours: os próprios horários, só leitura.
grant select (id, staff_id, weekday, start_time, end_time) on public.working_hours to agendei_staff;
create policy working_hours_staff_read on public.working_hours
  for select to agendei_staff
  using (staff_id = app.current_staff_id());

-- time_off: os próprios bloqueios. Lê, cria e apaga; sem update.
grant select (id, staff_id, period, created_at) on public.time_off to agendei_staff;
grant insert (staff_id, period) on public.time_off to agendei_staff;
grant delete on public.time_off to agendei_staff;
create policy time_off_staff_read on public.time_off
  for select to agendei_staff
  using (staff_id = app.current_staff_id());
create policy time_off_staff_insert on public.time_off
  for insert to agendei_staff
  with check (staff_id = app.current_staff_id());
create policy time_off_staff_delete on public.time_off
  for delete to agendei_staff
  using (staff_id = app.current_staff_id());

-- Sem grant nem policy para agendei_staff: users, sessions, jobs, staff_services de outros
-- profissionais, staff_invites e as colunas de contato dos clientes.

-- ---------------------------------------------------------------------------
-- Convite: criar (dono)
-- ---------------------------------------------------------------------------
-- Cria o convite e invalida os pendentes anteriores do mesmo profissional. Exige e-mail no
-- cadastro (é para ele que o convite é aceito) e que o profissional ainda não tenha conta.
create or replace function app.create_staff_invite(
  p_staff_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_user_id uuid;
  v_id uuid;
begin
  if not public.is_staff_owner(p_staff_id) then
    raise exception 'profissional não encontrado'
      using errcode = 'P0001', hint = 'not_owner';
  end if;

  select s.email, s.user_id into v_email, v_user_id
  from public.staff s
  where s.id = p_staff_id;

  if v_user_id is not null then
    raise exception 'este profissional já tem conta'
      using errcode = 'P0001', hint = 'already_linked';
  end if;

  if nullif(btrim(v_email), '') is null then
    raise exception 'cadastre o e-mail do profissional antes de convidar'
      using errcode = 'P0001', hint = 'staff_without_email';
  end if;

  if p_token_hash is null or length(p_token_hash) <> 64 then
    raise exception 'convite inválido'
      using errcode = 'P0001', hint = 'invite_invalid';
  end if;

  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'validade do convite inválida'
      using errcode = 'P0001', hint = 'invite_invalid';
  end if;

  delete from public.staff_invites
  where staff_id = p_staff_id and used_at is null;

  insert into public.staff_invites (staff_id, token_hash, expires_at)
  values (p_staff_id, p_token_hash, p_expires_at)
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Convite: consultar (público, pelo token)
-- ---------------------------------------------------------------------------
-- Devolve os dados da página do convite só se ele ainda vale (não usado, não expirado, sem conta
-- vinculada). Convite inválido devolve zero linhas.
create or replace function app.get_staff_invite(p_token_hash text)
returns table (
  staff_name text,
  business_name text,
  invite_email text,
  account_exists boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.name,
    b.name,
    lower(btrim(s.email)),
    exists (select 1 from public.users u where u.email = lower(btrim(s.email)))
  from public.staff_invites si
  join public.staff s on s.id = si.staff_id
  join public.businesses b on b.id = s.business_id
  where si.token_hash = p_token_hash
    and si.used_at is null
    and si.expires_at > now()
    and s.user_id is null
    and s.email is not null;
$$;

-- ---------------------------------------------------------------------------
-- Convite: aceitar (público, depois que o servidor autenticou ou criou a conta)
-- ---------------------------------------------------------------------------
-- Atômico: trava o convite e o profissional (for update). Duas aceitações concorrentes: a
-- segunda espera, reavalia o convite já usado e falha com invite_invalid.
create or replace function app.accept_staff_invite(p_token_hash text, p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite record;
  v_user_email text;
begin
  select si.id as invite_id, s.id as staff_id, s.email as staff_email, s.user_id as staff_user_id
    into v_invite
  from public.staff_invites si
  join public.staff s on s.id = si.staff_id
  where si.token_hash = p_token_hash
    and si.used_at is null
    and si.expires_at > now()
  for update of si, s;

  if not found or v_invite.staff_user_id is not null then
    raise exception 'convite inválido ou expirado'
      using errcode = 'P0001', hint = 'invite_invalid';
  end if;

  if p_user_id is null then
    raise exception 'conta não encontrada'
      using errcode = 'P0001', hint = 'account_not_found';
  end if;

  select u.email into v_user_email
  from public.users u
  where u.id = p_user_id;

  if not found then
    raise exception 'conta não encontrada'
      using errcode = 'P0001', hint = 'account_not_found';
  end if;

  if v_invite.staff_email is null
     or lower(btrim(v_user_email)) <> lower(btrim(v_invite.staff_email)) then
    raise exception 'o convite foi enviado para outro e-mail'
      using errcode = 'P0001', hint = 'email_mismatch';
  end if;

  if exists (
    select 1 from public.staff s
    where s.user_id = p_user_id and s.id <> v_invite.staff_id
  ) then
    raise exception 'esta conta já é profissional de outro negócio'
      using errcode = 'P0001', hint = 'already_staff';
  end if;

  update public.staff set user_id = p_user_id where id = v_invite.staff_id;
  update public.staff_invites set used_at = now() where id = v_invite.invite_id;

  return v_invite.staff_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Revogar acesso (dono)
-- ---------------------------------------------------------------------------
-- Tira o vínculo e apaga as sessões da conta, se ela não for dona de nenhum negócio (dono e
-- profissional ao mesmo tempo mantém a sessão do painel do dono).
create or replace function app.revoke_staff_access(p_staff_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  if not public.is_staff_owner(p_staff_id) then
    raise exception 'profissional não encontrado'
      using errcode = 'P0001', hint = 'not_owner';
  end if;

  select s.user_id into v_user_id
  from public.staff s
  where s.id = p_staff_id
  for update;

  if v_user_id is null then
    return;
  end if;

  update public.staff set user_id = null where id = p_staff_id;

  if not exists (select 1 from public.businesses b where b.owner_id = v_user_id) then
    delete from public.sessions where user_id = v_user_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Estado de acesso dos profissionais do negócio (dono): COM ACESSO, CONVITE ENVIADO, SEM ACESSO
-- ---------------------------------------------------------------------------
-- staff_invites não é legível pelo dono; esta função devolve só o estado, sem hash nem token.
create or replace function app.staff_access_status(p_business_id uuid)
returns table (staff_id uuid, has_account boolean, invite_pending boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.user_id is not null,
    exists (
      select 1 from public.staff_invites si
      where si.staff_id = s.id
        and si.used_at is null
        and si.expires_at > now()
    )
  from public.staff s
  where s.business_id = p_business_id
    and public.is_business_owner(p_business_id);
$$;

-- ---------------------------------------------------------------------------
-- Permissões das funções de convite
-- ---------------------------------------------------------------------------
revoke execute on function app.create_staff_invite(uuid, text, timestamptz) from public;
revoke execute on function app.get_staff_invite(text) from public;
revoke execute on function app.accept_staff_invite(text, uuid) from public;
revoke execute on function app.revoke_staff_access(uuid) from public;

grant execute on function app.create_staff_invite(uuid, text, timestamptz) to agendei_owner;
grant execute on function app.revoke_staff_access(uuid) to agendei_owner;
grant execute on function app.staff_access_status(uuid) to agendei_owner;
revoke execute on function app.staff_access_status(uuid) from public;
grant execute on function app.get_staff_invite(text) to agendei_anon;
grant execute on function app.accept_staff_invite(text, uuid) to agendei_anon;
