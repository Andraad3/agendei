-- E3: fotos dos serviços (docs/PLANO.md, Fase 6). Até 6 fotos por serviço, em ordem, com texto
-- alternativo. Como as fotos de perfil (0010), o banco guarda só a KEY; o arquivo fica no
-- armazenamento (R2 ou disco) e a key é gerada pelo servidor (lib/storage/chave.ts).
--
-- Formato da key (o mesmo de lib/storage/chave.ts):
--   negocios/<business_id>/servicos/<service_id>/<uuid>.webp
--
-- Limpeza: qualquer remoção de linha (foto avulsa, serviço excluído, negócio excluído pelo cascade)
-- enfileira um job `delete_object` pela trigger service_photos_cleanup. Não depende de quem apagou.

-- ---------------------------------------------------------------------------
-- Tabela
-- ---------------------------------------------------------------------------
create table public.service_photos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  service_id uuid not null,
  key text not null unique check (
    key ~ '^negocios/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/servicos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
    and key like 'negocios/' || business_id::text || '/servicos/' || service_id::text || '/%'
  ),
  alt text check (alt is null or char_length(alt) <= 120),
  position integer not null check (position >= 0),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  created_at timestamptz not null default now(),
  -- O negócio da foto é sempre o do serviço (services tem unique (id, business_id), 0001).
  constraint service_photos_service_fkey
    foreign key (service_id, business_id) references public.services (id, business_id) on delete cascade,
  -- Deferrable: reordenar troca posições dentro de uma transação sem violar a unicidade no meio.
  constraint service_photos_position_key
    unique (service_id, position) deferrable initially deferred
);

create index service_photos_business_id_idx on public.service_photos (business_id);

-- ---------------------------------------------------------------------------
-- Limite de 6 fotos por serviço (no banco, não só na UI). A trava do serviço (for update) faz
-- dois inserts concorrentes passarem um de cada vez: o segundo conta com o primeiro já gravado.
-- ---------------------------------------------------------------------------
create or replace function public.check_service_photo_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  perform 1 from public.services where id = new.service_id for update;

  select count(*) into v_total from public.service_photos where service_id = new.service_id;
  if v_total >= 6 then
    raise exception 'o serviço já tem 6 fotos'
      using errcode = 'P0001', hint = 'too_many_photos';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_service_photo_limit() from public, agendei_anon, agendei_owner, agendei_staff, agendei_worker;

create trigger service_photos_limit
  before insert on public.service_photos
  for each row execute function public.check_service_photo_limit();

-- ---------------------------------------------------------------------------
-- Limpeza: foto removida (de qualquer causa) enfileira o job delete_object com a key.
-- Não chama app.enqueue_photo_delete: essa função confere quem chama, e num cascade (negócio ou
-- serviço excluído) a linha do dono já sumiu quando o trigger roda.
-- ---------------------------------------------------------------------------
create or replace function public.enqueue_service_photo_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.jobs (type, payload, run_at, idempotency_key)
  values ('delete_object', jsonb_build_object('key', old.key), now(), 'delete_object:' || old.key)
  on conflict (idempotency_key) do nothing;
  return null;
end;
$$;

revoke execute on function public.enqueue_service_photo_cleanup() from public, agendei_anon, agendei_owner, agendei_staff, agendei_worker;

create trigger service_photos_cleanup
  after delete on public.service_photos
  for each row execute function public.enqueue_service_photo_cleanup();

-- ---------------------------------------------------------------------------
-- Endurecimento de app.enqueue_photo_delete (0010): antes aceitava qualquer key de quem chamava.
-- Agora só aceita keys do negócio do chamador, no formato gerado pelo servidor:
--   dono:        negocios/<negócio dele>/...
--   profissional: negocios/<negócio>/profissionais/<o próprio staff_id>/...
-- Caso contrário, erro com hint = 'photo_key_forbidden'. Mantém o nome e os grants da 0010.
-- ---------------------------------------------------------------------------
create or replace function app.enqueue_photo_delete(p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_negocio uuid;
  v_staff uuid;
begin
  if p_key is null then
    return;
  end if;

  -- Formato completo (o mesmo do check das tabelas e de lib/storage/chave.ts): sem '..', sem barra extra.
  if p_key !~ '^negocios/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(perfil/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|profissionais/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|servicos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$' then
    raise exception 'chave de foto fora do formato' using errcode = 'P0001', hint = 'photo_key_forbidden';
  end if;

  -- Dono: a key precisa estar sob um negócio dele.
  select b.id into v_negocio
    from public.businesses b
   where b.owner_id = app.current_user_id()
     and p_key like 'negocios/' || b.id::text || '/%'
   limit 1;

  if v_negocio is null then
    -- Profissional: só a própria pasta de fotos (negocios/<negócio>/profissionais/<staff_id>/).
    select s.id into v_staff
      from public.staff s
     where s.id = app.current_staff_id()
       and p_key like 'negocios/' || s.business_id::text || '/profissionais/' || s.id::text || '/%'
     limit 1;

    if v_staff is null then
      raise exception 'chave de foto fora do seu cadastro' using errcode = '42501', hint = 'photo_key_forbidden';
    end if;
  end if;

  insert into public.jobs (type, payload, run_at, idempotency_key)
  values ('delete_object', jsonb_build_object('key', p_key), now(), 'delete_object:' || p_key)
  on conflict (idempotency_key) do nothing;
end;
$$;

revoke execute on function app.enqueue_photo_delete(text) from public;
grant execute on function app.enqueue_photo_delete(text) to agendei_owner, agendei_staff;

-- ---------------------------------------------------------------------------
-- RLS e grants
-- ---------------------------------------------------------------------------
alter table public.service_photos enable row level security;

revoke all on public.service_photos from public, agendei_anon, agendei_owner, agendei_staff, agendei_worker;

-- anon: só colunas da galeria (sem business_id nem created_at). A policy limita aos serviços ativos.
grant select (id, service_id, key, alt, position, width, height) on public.service_photos to agendei_anon;

-- dono: CRUD nas fotos do próprio negócio. Não troca business_id, service_id nem a key (só alt e position).
grant select, insert, delete on public.service_photos to agendei_owner;
grant update (alt, position) on public.service_photos to agendei_owner;

-- profissional: lê as fotos do negócio (para mostrar, se for preciso). Não escreve.
grant select (id, business_id, service_id, key, alt, position, width, height, created_at)
  on public.service_photos to agendei_staff;

create policy service_photos_anon_public_read on public.service_photos
  for select to agendei_anon
  using (exists (select 1 from public.services sv where sv.id = service_id and sv.active));

create policy service_photos_owner_all on public.service_photos
  for all to agendei_owner
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

create policy service_photos_staff_read on public.service_photos
  for select to agendei_staff
  using (
    exists (
      select 1 from public.staff s
       where s.id = app.current_staff_id()
         and s.business_id = public.service_photos.business_id
    )
  );
