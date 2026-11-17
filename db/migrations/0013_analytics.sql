-- E5: desempenho (analytics próprio). Ver docs/PLANO.md, Fase 7, e docs/ESCOPO.md, item 5.
--
-- Privacidade: a tabela não tem IP, user agent, e-mail, telefone nem nome. O visitante é um
-- identificador de 32 hex que o servidor calcula (HMAC do dia, slug, IP e user agent) e que muda
-- todo dia UTC. Nada disso vai para log (ver app/api/eventos e lib/analytics/visitante.ts).
--
-- Gravação: só pela função app.record_event (security definer, executável só por agendei_anon),
-- que valida, resolve o negócio pelo slug, deduplica e limita. Anon não tem nenhum acesso direto.
-- Leitura: só o dono do negócio (RLS). Staff e worker não leem os eventos.
--
-- Preço congelado: bookings.price_cents é gravado na criação (trigger) e não muda depois. Assim a
-- receita do passado não se altera quando o dono muda o preço do serviço.
--
-- Retenção: public.purge_analytics_events apaga eventos com mais de 400 dias. Roda como job
-- (lib/jobs/handlers/purge-analytics.ts), que se reagenda para o dia seguinte.

-- ---------------------------------------------------------------------------
-- 1. Preço congelado na reserva
-- ---------------------------------------------------------------------------
alter table public.bookings add column price_cents integer check (price_cents >= 0);

-- Backfill: reservas que já existem recebem o preço atual do serviço (não há histórico anterior).
update public.bookings b
   set price_cents = s.price_cents
  from public.services s
 where s.id = b.service_id
   and s.business_id = b.business_id;

-- Preenche na inserção quando o chamador não informa (create_booking não informa).
create or replace function public.freeze_booking_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.price_cents is null then
    select sv.price_cents into new.price_cents
      from public.services sv
     where sv.id = new.service_id
       and sv.business_id = new.business_id;
  end if;
  return new;
end;
$$;

revoke execute on function public.freeze_booking_price() from public, agendei_anon, agendei_owner, agendei_staff, agendei_worker;

create trigger bookings_freeze_price
  before insert on public.bookings
  for each row execute function public.freeze_booking_price();

-- Depois de gravado, o preço da reserva não muda (nem pelo dono, que tem UPDATE na tabela).
create or replace function public.keep_booking_price()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'o preço da reserva é congelado'
    using errcode = 'P0001', hint = 'price_frozen';
end;
$$;

revoke execute on function public.keep_booking_price() from public, agendei_anon, agendei_owner, agendei_staff, agendei_worker;

create trigger bookings_keep_price
  before update of price_cents on public.bookings
  for each row
  when (new.price_cents is distinct from old.price_cents)
  execute function public.keep_booking_price();

alter table public.bookings alter column price_cents set not null;

-- Grants: o dono já lê bookings pelo grant de tabela (0002), então lê price_cents. Anon e staff
-- não têm a coluna nos grants (anon não lê bookings; staff tem lista de colunas sem preço).

-- ---------------------------------------------------------------------------
-- 2. Tabela de eventos
-- ---------------------------------------------------------------------------
create table public.analytics_events (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null check (kind in (
    'page_view', 'service_click', 'step_view',
    'whatsapp_click', 'instagram_click', 'map_click', 'share_click'
  )),
  -- Sem check de "obrigatório" aqui: ON DELETE SET NULL é um UPDATE, e um check quebraria a
  -- exclusão do serviço. A regra de service_click fica no trigger de inserção, abaixo.
  service_id uuid,
  step text check (step in ('profissional', 'dia', 'horario', 'dados', 'confirmado')),
  visitor_id text not null check (visitor_id ~ '^[0-9a-f]{32}$'),
  occurred_at timestamptz not null default now(),
  foreign key (service_id, business_id)
    references public.services (id, business_id) on delete set null (service_id),
  check (step is null or kind = 'step_view'),
  check (kind <> 'step_view' or step is not null)
);

-- Regra: service_click sempre tem serviço (só na inserção; excluir o serviço depois zera o campo).
create or replace function public.require_service_for_click()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind = 'service_click' and new.service_id is null then
    raise exception 'service_click exige service_id'
      using errcode = '23514', hint = 'service_required';
  end if;
  return new;
end;
$$;

revoke execute on function public.require_service_for_click() from public, agendei_anon, agendei_owner, agendei_staff, agendei_worker;

create trigger analytics_events_require_service
  before insert on public.analytics_events
  for each row execute function public.require_service_for_click();

create index analytics_events_business_occurred_idx on public.analytics_events (business_id, occurred_at);
create index analytics_events_business_kind_occurred_idx on public.analytics_events (business_id, kind, occurred_at);
-- Dedup e teto por visitante (record_event).
create index analytics_events_business_visitor_occurred_idx on public.analytics_events (business_id, visitor_id, occurred_at);

-- ---------------------------------------------------------------------------
-- 3. RLS e grants
-- ---------------------------------------------------------------------------
alter table public.analytics_events enable row level security;

revoke all on public.analytics_events
  from public, agendei_anon, agendei_owner, agendei_staff, agendei_worker;

-- Dono: só leitura, nos eventos do próprio negócio. Nenhuma escrita direta.
grant select on public.analytics_events to agendei_owner;
create policy analytics_events_owner_select on public.analytics_events
  for select to agendei_owner
  using (public.is_business_owner(business_id));

-- anon, staff e worker: sem nenhum acesso direto (nem insert). Só pelas funções abaixo.

-- ---------------------------------------------------------------------------
-- 4. app.record_event: a única porta de gravação do anon
-- ---------------------------------------------------------------------------
-- Entradas inválidas, slug inexistente, serviço de outro negócio ou inativo: não grava e não dá
-- erro (o endpoint responde 204 em qualquer caso).
-- Dedup: page_view e step_view do mesmo visitante, negócio, tipo, passo e serviço em 30 min
-- gravam uma vez só.
-- Teto: no máximo 300 eventos por visitante e negócio por hora; o resto é descartado.
-- Concorrência: um advisory lock transacional por (negócio, visitante) serializa a checagem.
create or replace function app.record_event(
  p_slug text,
  p_kind text,
  p_service_id uuid,
  p_step text,
  p_visitor_id text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
  v_recent integer;
begin
  if p_slug is null or p_kind is null or p_visitor_id is null
     or p_visitor_id !~ '^[0-9a-f]{32}$' then
    return;
  end if;

  if p_kind not in ('page_view', 'service_click', 'step_view',
                    'whatsapp_click', 'instagram_click', 'map_click', 'share_click') then
    return;
  end if;

  -- step só com step_view, e step_view sempre com step
  if p_step is not null and p_step not in ('profissional', 'dia', 'horario', 'dados', 'confirmado') then
    return;
  end if;
  if (p_kind = 'step_view') <> (p_step is not null) then
    return;
  end if;

  if p_kind = 'service_click' and p_service_id is null then
    return;
  end if;

  select b.id into v_business
    from public.businesses b
   where b.slug = p_slug;
  if v_business is null then
    return;
  end if;

  if p_service_id is not null and not exists (
    select 1 from public.services sv
     where sv.id = p_service_id
       and sv.business_id = v_business
       and sv.active
  ) then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_business::text || ':' || p_visitor_id, 0));

  if p_kind in ('page_view', 'step_view') and exists (
    select 1 from public.analytics_events e
     where e.business_id = v_business
       and e.visitor_id = p_visitor_id
       and e.kind = p_kind
       and e.step is not distinct from p_step
       and e.service_id is not distinct from p_service_id
       and e.occurred_at > now() - interval '30 minutes'
  ) then
    return;
  end if;

  select count(*) into v_recent
    from public.analytics_events e
   where e.business_id = v_business
     and e.visitor_id = p_visitor_id
     and e.occurred_at > now() - interval '1 hour';
  if v_recent >= 300 then
    return;
  end if;

  insert into public.analytics_events (business_id, kind, service_id, step, visitor_id)
  values (v_business, p_kind, p_service_id, p_step, p_visitor_id);
end;
$$;

revoke execute on function app.record_event(text, text, uuid, text, text) from public;
grant execute on function app.record_event(text, text, uuid, text, text) to agendei_anon;

-- ---------------------------------------------------------------------------
-- 5. app.visitante_da_casa: a requisição vem do próprio dono ou de um profissional do negócio?
-- ---------------------------------------------------------------------------
-- Olha a sessão SEM renovar (get_session_user renova; aqui não). Devolve só um boolean: o anon
-- não lê sessions nem users. Sessão ausente, expirada ou de outra conta: false.
create or replace function app.visitante_da_casa(p_id_hash bytea, p_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.sessions se
      join public.businesses b on b.slug = p_slug
     where se.id_hash = p_id_hash
       and se.expires_at > now()
       and (
         b.owner_id = se.user_id
         or exists (
           select 1 from public.staff st
            where st.business_id = b.id
              and st.user_id = se.user_id
         )
       )
  );
$$;

revoke execute on function app.visitante_da_casa(bytea, text) from public;
grant execute on function app.visitante_da_casa(bytea, text) to agendei_anon;

-- ---------------------------------------------------------------------------
-- 6. Retenção: apaga eventos mais antigos que p_retencao (job purge_analytics_events)
-- ---------------------------------------------------------------------------
create or replace function public.purge_analytics_events(p_retencao interval default interval '400 days')
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apagados bigint;
begin
  delete from public.analytics_events
   where occurred_at < now() - p_retencao;
  get diagnostics v_apagados = row_count;
  return v_apagados;
end;
$$;

revoke execute on function public.purge_analytics_events(interval) from public, agendei_anon, agendei_owner, agendei_staff;
grant execute on function public.purge_analytics_events(interval) to agendei_worker;

-- ---------------------------------------------------------------------------
-- 7. Faltas: marcar e desfazer (dono, em reservas já iniciadas)
-- ---------------------------------------------------------------------------
-- Escrita pelo painel do dono com UPDATE em bookings (RLS: bookings_owner_all). As regras de
-- "já iniciou" e "estava com falta" ficam em lib/painel/faltas.ts (withOwner) e aqui como
-- proteção extra: a função só mexe em reservas do dono que já começaram.
create or replace function public.marcar_falta(p_booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
begin
  if not exists (
    select 1 from public.bookings b
     where b.id = p_booking_id
       and public.is_business_owner(b.business_id)
  ) then
    raise exception 'reserva não encontrada'
      using errcode = 'P0001', hint = 'not_found';
  end if;

  update public.bookings b
     set status = 'no_show'
   where b.id = p_booking_id
     and b.status = 'confirmed'
     and lower(b.period) <= now()
  returning b.* into v_booking;

  if not found then
    raise exception 'só dá para marcar falta numa reserva confirmada que já começou'
      using errcode = 'P0001', hint = 'not_started_or_not_confirmed';
  end if;

  return v_booking;
end;
$$;

create or replace function public.desfazer_falta(p_booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
begin
  if not exists (
    select 1 from public.bookings b
     where b.id = p_booking_id
       and public.is_business_owner(b.business_id)
  ) then
    raise exception 'reserva não encontrada'
      using errcode = 'P0001', hint = 'not_found';
  end if;

  begin
    update public.bookings b
       set status = 'confirmed'
     where b.id = p_booking_id
       and b.status = 'no_show'
    returning b.* into v_booking;
  exception
    when exclusion_violation then
      raise exception 'horário acabou de ser ocupado'
        using errcode = 'P0001', hint = 'slot_taken';
  end;

  if not found then
    raise exception 'a reserva não está marcada como falta'
      using errcode = 'P0001', hint = 'not_no_show';
  end if;

  return v_booking;
end;
$$;

revoke execute on function public.marcar_falta(uuid) from public, agendei_anon, agendei_staff, agendei_worker;
grant execute on function public.marcar_falta(uuid) to agendei_owner;
revoke execute on function public.desfazer_falta(uuid) from public, agendei_anon, agendei_staff, agendei_worker;
grant execute on function public.desfazer_falta(uuid) to agendei_owner;
