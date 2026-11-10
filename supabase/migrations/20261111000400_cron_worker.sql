-- Worker de jobs disparado pelo cron do Supabase (T9). Ver docs/DEPLOY.md.
--
-- Cadeia: pg_cron (todo minuto) -> public.trigger_jobs_worker() -> pg_net (POST HTTP)
--         -> /api/cron/jobs (app Next, autenticado por CRON_SECRET) -> runOnce -> fila `jobs`.
--
-- Por que pg_cron e não o Vercel Cron: o disparo fica no mesmo lugar da fila, sem depender
-- do plano da Vercel nem de um timer no servidor, e a frequência é de minuto em minuto.
--
-- Segredos no Supabase Vault (nunca no código nem no repositório):
--   agendei_app_url      origem pública do app, ex.: https://agendei.vercel.app
--   agendei_cron_secret  o mesmo valor de CRON_SECRET no app
-- Sem qualquer um dos dois, trigger_jobs_worker() não faz nada (é o caso no dev local).
--
-- Reaplicável: create ... if not exists, create or replace e o agendamento é refeito do zero.

-- ---------------------------------------------------------------------------
-- Extensões. pg_cron e pg_net não são relocáveis: não passe `with schema`.
-- pg_cron cria o schema `cron`; pg_net cria o schema `net`.
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ---------------------------------------------------------------------------
-- trigger_jobs_worker: lê os segredos do Vault e faz o POST para o worker.
-- security definer (roda como dono, que lê o Vault); search_path vazio, nomes qualificados.
-- ---------------------------------------------------------------------------
create or replace function public.trigger_jobs_worker()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app_url text;
  v_secret text;
begin
  select ds.decrypted_secret into v_app_url
    from vault.decrypted_secrets ds
   where ds.name = 'agendei_app_url';

  select ds.decrypted_secret into v_secret
    from vault.decrypted_secrets ds
   where ds.name = 'agendei_cron_secret';

  -- Sem segredos configurados (dev local, ou produção ainda não preparada): não faz nada.
  if v_app_url is null or v_app_url = '' or v_secret is null or v_secret = '' then
    return;
  end if;

  perform net.http_post(
    url := rtrim(v_app_url, '/') || '/api/cron/jobs',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || v_secret,
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
end;
$$;

-- Só o próprio cron (postgres) executa. O Supabase concede EXECUTE em funções de public
-- por padrão, então revogamos explicitamente de anon e authenticated.
revoke execute on function public.trigger_jobs_worker() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Agendamento idempotente: remove o job antigo (se existir) e cria de novo.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from cron.job where jobname = 'agendei-jobs-worker') then
    perform cron.unschedule('agendei-jobs-worker');
  end if;
end;
$$;

select cron.schedule(
  'agendei-jobs-worker',
  '* * * * *',
  $$select public.trigger_jobs_worker()$$
);
