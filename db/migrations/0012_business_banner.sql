-- E4: banner de fundo da página pública (docs/PLANO.md, Fase 7). O arquivo fica no armazenamento
-- (R2 ou disco) e o banco guarda só a KEY, como as fotos de perfil (0010) e de serviço (0011).
-- `banner_tint` é a cor média da imagem em #rrggbb: o placeholder enquanto a foto carrega.
--
-- Formato da key (o mesmo de lib/storage/chave.ts):
--   negocios/<business_id>/banner/<uuid>.webp
--
-- Limpeza: trocar ou remover o banner enfileira o job `delete_object` com a key antiga pela função
-- app.enqueue_photo_delete (na mesma transação da troca). Excluir o negócio enfileira por trigger.

-- ---------------------------------------------------------------------------
-- Colunas
-- ---------------------------------------------------------------------------
alter table public.businesses
  add column banner_key text check (
    banner_key is null or banner_key ~ '^negocios/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/banner/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
  ),
  add column banner_tint text check (banner_tint is null or banner_tint ~ '^#[0-9a-f]{6}$'),
  -- A key tem de ser do próprio negócio (o id é da mesma linha). Pega key de outro negócio.
  add constraint businesses_banner_key_do_negocio check (
    banner_key is null or banner_key like 'negocios/' || id::text || '/banner/%'
  ),
  -- Preenchidas e zeradas juntas: sem banner não sobra cor, e sem cor não existe banner.
  add constraint businesses_banner_par check ((banner_key is null) = (banner_tint is null));

-- ---------------------------------------------------------------------------
-- Grants de coluna
-- ---------------------------------------------------------------------------
-- anon: a página pública mostra o banner e a cor de placeholder.
grant select (banner_key, banner_tint) on public.businesses to agendei_anon;

-- dono: troca o banner do próprio negócio. As policies de owner limitam à linha dele.
-- (o select já vem do grant de tabela da 0002)
grant update (banner_key, banner_tint) on public.businesses to agendei_owner;

-- profissional: nada novo. Não lê nem troca o banner (sem grant nas colunas).

-- ---------------------------------------------------------------------------
-- Fila: app.enqueue_photo_delete passa a aceitar também a pasta banner/ (0011 não a conhecia).
-- Mantém o nome, os grants e as regras de dono e de profissional da 0011.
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
  if p_key !~ '^negocios/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(perfil/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|profissionais/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|servicos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|banner/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$' then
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
-- Trigger novo (não altera o da 0010): negócio excluído enfileira a limpeza do banner. Cobre o
-- caminho de exclusão inteiro, como o trigger de foto de perfil.
-- ---------------------------------------------------------------------------
create or replace function public.enqueue_banner_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.banner_key is not null then
    insert into public.jobs (type, payload, run_at, idempotency_key)
    values ('delete_object', jsonb_build_object('key', old.banner_key), now(), 'delete_object:' || old.banner_key)
    on conflict (idempotency_key) do nothing;
  end if;
  return null;
end;
$$;

revoke execute on function public.enqueue_banner_cleanup() from public, agendei_anon, agendei_owner, agendei_staff, agendei_worker;

create trigger businesses_banner_cleanup
  after delete on public.businesses
  for each row execute function public.enqueue_banner_cleanup();
