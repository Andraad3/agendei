-- E2: fotos de perfil (docs/PLANO.md, Fase 6). O arquivo fica no armazenamento (R2 ou disco) e
-- o banco guarda só a KEY. A key sempre é gerada pelo servidor (lib/storage/chave.ts); o check
-- abaixo recusa qualquer formato diferente, mesmo vindo de uma consulta manual.
--
-- Formato (o mesmo de lib/storage/chave.ts):
--   negocios/<business_id>/perfil/<uuid>.webp                        (logo/foto do negócio)
--   negocios/<business_id>/profissionais/<staff_id>/<uuid>.webp      (foto do profissional)
--
-- Limpeza: cada troca ou remoção enfileira um job `delete_object` com a key antiga (mesma
-- transação da troca, função app.enqueue_photo_delete). Excluir um negócio ou um profissional
-- faz o mesmo por trigger (ver o final do arquivo): a limpeza não depende de quem apagou a linha.

-- ---------------------------------------------------------------------------
-- Colunas
-- ---------------------------------------------------------------------------
alter table public.businesses
  add column photo_key text check (
    photo_key is null or photo_key ~ '^negocios/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/perfil/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
  );

alter table public.staff
  add column photo_key text check (
    photo_key is null or photo_key ~ '^negocios/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/profissionais/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
  );

-- ---------------------------------------------------------------------------
-- Grants de coluna
-- ---------------------------------------------------------------------------
-- anon: a página pública mostra a foto do negócio e dos profissionais ativos.
grant select (photo_key) on public.businesses to agendei_anon;
grant select (photo_key) on public.staff to agendei_anon;

-- dono: lê (table-level já cobre as colunas novas em businesses e staff) e troca a foto do
-- próprio negócio e de cada profissional. As policies de owner limitam às linhas dele.
grant update (photo_key) on public.businesses to agendei_owner;
grant update (photo_key) on public.staff to agendei_owner;

-- profissional: lê a própria foto e a do negócio (colunas que a página já usa). Altera só a
-- própria foto, na própria linha: nada de foto do negócio nem de colega.
grant select (photo_key) on public.businesses to agendei_staff;
grant select (photo_key) on public.staff to agendei_staff;
grant update (photo_key) on public.staff to agendei_staff;

create policy staff_self_photo_update on public.staff
  for update to agendei_staff
  using (id = app.current_staff_id())
  with check (id = app.current_staff_id());

-- ---------------------------------------------------------------------------
-- Fila: enfileirar a limpeza de uma key (chamada pelo dono e pelo profissional, na mesma
-- transação da troca). Security definer: o papel do chamador não tem grant em jobs.
-- ---------------------------------------------------------------------------
create or replace function app.enqueue_photo_delete(p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_key is null then
    return;
  end if;

  insert into public.jobs (type, payload, run_at, idempotency_key)
  values ('delete_object', jsonb_build_object('key', p_key), now(), 'delete_object:' || p_key)
  on conflict (idempotency_key) do nothing;
end;
$$;

revoke execute on function app.enqueue_photo_delete(text) from public;
grant execute on function app.enqueue_photo_delete(text) to agendei_owner, agendei_staff;

-- ---------------------------------------------------------------------------
-- Trigger: negócio ou profissional excluído enfileira a limpeza da foto. Trigger (e não a
-- action) porque cobre todo caminho de exclusão, inclusive o cascade de businesses → staff.
-- ---------------------------------------------------------------------------
create or replace function public.enqueue_photo_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.photo_key is not null then
    insert into public.jobs (type, payload, run_at, idempotency_key)
    values ('delete_object', jsonb_build_object('key', old.photo_key), now(), 'delete_object:' || old.photo_key)
    on conflict (idempotency_key) do nothing;
  end if;
  return null;
end;
$$;

revoke execute on function public.enqueue_photo_cleanup() from public, agendei_anon, agendei_owner, agendei_staff, agendei_worker;

create trigger businesses_photo_cleanup
  after delete on public.businesses
  for each row execute function public.enqueue_photo_cleanup();

create trigger staff_photo_cleanup
  after delete on public.staff
  for each row execute function public.enqueue_photo_cleanup();
