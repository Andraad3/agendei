-- Base do Agendei em Postgres puro (substitui supabase/migrations/, ver docs/MIGRACAO-POSTGRES.md).
--
-- Convenções:
--   * PKs uuid com gen_random_uuid().
--   * Instantes sempre em timestamptz (UTC no banco).
--   * Horário de funcionamento em `time` (hora local do negócio), combinado com businesses.timezone.
--   * weekday segue o padrão do Postgres: 0 = domingo ... 6 = sábado.
--
-- Esta migration cria: papéis, extensões, schema `app`, autenticação própria (users, sessions)
-- e o modelo de dados. Regras (RLS, grants, funções) ficam nas próximas migrations.

-- ---------------------------------------------------------------------------
-- Papéis
-- ---------------------------------------------------------------------------
-- agendei_app: LOGIN usado pelo app e pelo worker. Sem privilégio nenhum sozinho (falha fechada);
-- é membro dos três papéis abaixo e troca com SET LOCAL ROLE dentro de cada transação.
-- NOINHERIT: não herda privilégios dos papéis sem SET ROLE. A senha vem de APP_DB_PASSWORD
-- (scripts/migrate.ts), nunca desta migration.
do $$
begin
  if not exists (select from pg_roles where rolname = 'agendei_anon') then
    create role agendei_anon nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'agendei_owner') then
    create role agendei_owner nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'agendei_worker') then
    create role agendei_worker nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'agendei_app') then
    create role agendei_app login noinherit;
  end if;
end;
$$;

grant agendei_anon, agendei_owner, agendei_worker to agendei_app;

create schema if not exists app;

grant usage on schema public, app to agendei_anon, agendei_owner, agendei_worker;

create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------
-- Autenticação própria (substitui auth.users)
-- ---------------------------------------------------------------------------
create table public.users (
  id uuid primary key default gen_random_uuid(),
  -- e-mail sempre em minúsculas e sem espaços (as funções de app.* normalizam antes de gravar)
  email text not null unique check (email = lower(btrim(email)) and email like '%_@_%'),
  -- hash argon2id (lib/auth/password.ts). Nunca legível por agendei_anon nem agendei_owner.
  password_hash text not null check (length(password_hash) > 0),
  created_at timestamptz not null default now()
);

-- Sessão: o cookie carrega um token aleatório; o banco guarda só o sha256 dele.
create table public.sessions (
  id_hash bytea primary key check (octet_length(id_hash) = 32),
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now()
);

create index sessions_expires_at_idx on public.sessions (expires_at);

-- ---------------------------------------------------------------------------
-- businesses
-- ---------------------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  timezone text not null,
  -- antecedência mínima para reservar, em minutos
  min_notice_minutes integer not null default 60 check (min_notice_minutes >= 0),
  -- intervalo entre atendimentos do mesmo profissional, em minutos
  buffer_minutes integer not null default 10 check (buffer_minutes >= 0),
  -- antecedência mínima para o cliente cancelar/remarcar, em minutos
  cancel_notice_minutes integer not null default 120 check (cancel_notice_minutes >= 0),
  created_at timestamptz not null default now()
);

-- MVP: um dono tem um negócio (o painel assume isso). Garante no banco, não só no app.
create unique index businesses_owner_id_key on public.businesses (owner_id);

-- O fuso precisa existir no catálogo do Postgres. Um CHECK não pode consultar
-- pg_timezone_names (subquery), então usamos um trigger.
create or replace function public.validate_business_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'fuso horário inválido: %', new.timezone
      using errcode = '22023', hint = 'invalid_timezone';
  end if;
  return new;
end;
$$;

create trigger businesses_validate_timezone
  before insert or update of timezone on public.businesses
  for each row execute function public.validate_business_timezone();

-- ---------------------------------------------------------------------------
-- staff (profissionais)
-- ---------------------------------------------------------------------------
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  email text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, business_id)
);

create index staff_business_id_idx on public.staff (business_id);

-- ---------------------------------------------------------------------------
-- services (serviços)
-- ---------------------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  duration_minutes integer not null check (duration_minutes > 0),
  price_cents integer not null default 0 check (price_cents >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, business_id)
);

create index services_business_id_idx on public.services (business_id);

-- ---------------------------------------------------------------------------
-- staff_services (quais serviços cada profissional faz)
-- ---------------------------------------------------------------------------
create table public.staff_services (
  staff_id uuid not null references public.staff (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  primary key (staff_id, service_id)
);

create index staff_services_service_id_idx on public.staff_services (service_id);

-- ---------------------------------------------------------------------------
-- working_hours (horário semanal, em hora local do negócio)
-- ---------------------------------------------------------------------------
create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  check (start_time < end_time)
);

create index working_hours_staff_weekday_idx on public.working_hours (staff_id, weekday);

-- ---------------------------------------------------------------------------
-- time_off (bloqueios pontuais: folga, almoço, férias)
-- ---------------------------------------------------------------------------
create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  period tstzrange not null check (not isempty(period)),
  created_at timestamptz not null default now()
);

create index time_off_staff_period_idx on public.time_off using gist (staff_id, period);

-- ---------------------------------------------------------------------------
-- bookings (reservas)
-- ---------------------------------------------------------------------------
create type public.booking_status as enum ('confirmed', 'cancelled', 'completed', 'no_show');

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- FKs compostas: a reserva só pode apontar para profissional e serviço do mesmo negócio.
  -- Sem cascade: apagar um profissional/serviço com histórico falha; use active = false.
  staff_id uuid not null,
  service_id uuid not null,
  customer_name text not null check (length(trim(customer_name)) > 0),
  customer_email text not null check (customer_email like '%_@_%'),
  customer_phone text not null check (length(trim(customer_phone)) > 0),
  -- período SEM o buffer. O buffer é checado em create_booking (ver 0003_booking.sql).
  period tstzrange not null check (not isempty(period)),
  status public.booking_status not null default 'confirmed',
  created_at timestamptz not null default now(),
  foreign key (staff_id, business_id) references public.staff (id, business_id),
  foreign key (service_id, business_id) references public.services (id, business_id),
  -- Garantia dura contra sobreposição: nunca duas reservas confirmadas para o mesmo profissional.
  constraint bookings_no_overlap
    exclude using gist (staff_id with =, period with &&) where (status = 'confirmed')
);

create index bookings_business_period_idx on public.bookings using gist (business_id, period);
create index bookings_service_id_idx on public.bookings (service_id);
create index bookings_staff_id_idx on public.bookings (staff_id);

-- ---------------------------------------------------------------------------
-- jobs (fila no próprio Postgres: e-mails de confirmação e lembrete)
-- ---------------------------------------------------------------------------
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  run_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts > 0),
  last_error text,
  locked_at timestamptz,
  done_at timestamptz,
  failed_at timestamptz,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

-- Índice para pegar jobs prontos (pendentes, não mortos).
create index jobs_claimable_idx on public.jobs (run_at)
  where done_at is null and failed_at is null;
