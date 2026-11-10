# Deploy do Agendei

Produção = **Vercel** (Next.js) + **Supabase Cloud** (Postgres, Auth, Realtime, pg_cron, pg_net, Vault). O repositório é privado (`Andraad3/agendei`).

Os comandos abaixo rodam na sua máquina, na raiz do repositório, com a `main` atualizada. Nenhum segredo vai para o repositório: ele fica no Supabase Vault e nas variáveis da Vercel.

Decisões fixas:

- **Worker de jobs:** `pg_cron` (todo minuto) + `pg_net` chamam `POST /api/cron/jobs` no app. Não usamos Vercel Cron.
- **E-mail em produção:** só log por enquanto (sem `RESEND_API_KEY`). Como ligar o Resend está na seção 6.

Região: crie o projeto Supabase em **`sa-east-1`** (São Paulo) e configure a região das funções da Vercel para **`gru1`** (São Paulo), para as consultas do app e do worker não atravessarem o oceano.

---

## 1. Supabase Cloud

1. Crie o projeto no painel (https://supabase.com/dashboard): região **`sa-east-1`**. Anote o **project ref** (`abcdefghij...`, em Project Settings → General) e a **senha do banco**.

2. Entre pela CLI e vincule o repositório ao projeto:

   ```bash
   pnpm exec supabase login
   pnpm exec supabase link --project-ref <ref>
   ```

   `link` pede a senha do banco.

3. Aplique todas as migrations (inclui a do cron, `20261111000400_cron_worker.sql`):

   ```bash
   pnpm exec supabase db push
   ```

   `db push` não roda `supabase/seed.sql` (é só para o banco local). A demo entra pelo `pnpm seed:demo` (seção 4).

4. **Auth:** no painel, em Authentication → URL Configuration:
   - **Site URL:** a URL de produção da Vercel, por exemplo `https://agendei.vercel.app` (defina depois do passo 5; volte e ajuste se o domínio mudar).
   - **Redirect URLs:** `https://<app>/**` (inclua também a URL de preview, se houver).

5. **Realtime:** confira que `bookings` está na publicação `supabase_realtime`. A migration já faz isso; para conferir, no SQL Editor:

   ```sql
   select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime';
   ```

   Deve aparecer `public.bookings`. Se não aparecer, habilite em Database → Replication (ou Realtime) para a tabela `bookings`.

6. **Segredos do cron no Vault.** Use o SQL Editor (como `postgres`). `<url>` é a URL de produção do app, sem barra final; `<secret>` é o mesmo valor que você vai colocar em `CRON_SECRET` na Vercel (gere com `openssl rand -hex 32`):

   ```sql
   select vault.create_secret('<url>', 'agendei_app_url');
   select vault.create_secret('<secret>', 'agendei_cron_secret');
   ```

   Sem os dois, `trigger_jobs_worker()` não faz nada (é o caso até este passo). Para trocar um segredo depois, apague o antigo (`delete from vault.secrets where name = 'agendei_cron_secret';`) e crie de novo.

---

## 2. Vercel

1. Instale a CLI se precisar (`npm i -g vercel`), entre e vincule o diretório:

   ```bash
   vercel login
   vercel link
   ```

   Escolha o time e crie o projeto (ou use um existente). O `vercel link` cria `.vercel/`, que já está no `.gitignore`.

2. **Projeto:** em Settings:
   - **Node.js Version:** 24.x (igual ao CI).
   - **Function Region:** `gru1` (São Paulo).
   - Opcional: conecte o repositório `Andraad3/agendei` pela integração GitHub para deploy automático a cada push na `main`. Sem a integração, o deploy é manual (passo 4).

3. **Variáveis de ambiente.** Adicione cada uma em **Production** (`vercel env add <NOME> production`) e, se for usar preview, em **Preview**. Lembrete: as `NEXT_PUBLIC_*` são embutidas no build, então depois de mudar uma delas faça um novo deploy.

   | Nome | De onde vem | Production | Preview |
   |---|---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → *Project URL* (`https://<ref>.supabase.co`) | sim | só com um projeto Supabase de teste |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → API keys → *Publishable key* (`sb_publishable_...`) | sim | idem |
   | `SUPABASE_SECRET_KEY` | Supabase → API keys → *Secret key* (`sb_secret_...`). Só no servidor | sim | idem |
   | `DATABASE_URL` | Supabase → **Connect** → *Transaction pooler* (porta **6543**), com a senha do banco. Ver nota abaixo | sim | idem |
   | `APP_URL` | URL de produção da Vercel, sem barra final (`https://agendei.vercel.app`) | sim | não |
   | `BOOKING_TOKEN_SECRET` | `openssl rand -base64 48`. Obrigatório em produção (sem ele, o app falha ao responder) | sim | sim (outro valor) |
   | `CRON_SECRET` | `openssl rand -hex 32`. **O mesmo valor** do Vault (`agendei_cron_secret`) | sim | não |
   | `DEMO_OWNER_EMAIL` | E-mail do dono demo, que você controla (ex.: `demo@<seu-dominio>`) | sim | não |
   | `DEMO_OWNER_PASSWORD` | Senha da conta demo (≥ 8 caracteres) | sim | não |
   | `RESEND_API_KEY` / `EMAIL_FROM` | Resend (seção 6). Hoje ficam vazias | não | não |

   **Nota sobre `DATABASE_URL`:** use o **pooler de transação** (porta 6543), não a conexão direta (5432). A rota do cron abre uma conexão por request e fecha no fim, e o pooler de transação aguenta isso. Por isso o código usa `prepare: false` e `max: 1`. A senha do banco fica só nessa variável.

   **Nota sobre Preview:** preview com o banco de produção grava reservas reais no banco de produção. Ou deixe Preview sem essas variáveis, ou aponte para um projeto Supabase de teste.

4. **Deploy de produção:**

   ```bash
   vercel deploy --prod
   ```

   Anote a URL que a CLI mostra. Se for diferente do que você pôs em `APP_URL` e no Vault (`agendei_app_url`), corrija e faça um novo deploy.

   O plano Hobby limita funções a 60 s. A rota `/api/cron/jobs` declara `maxDuration = 60`, que cabe nesse limite.

---

## 3. Pós-deploy: checagens

Defina no seu terminal (não cole no histórico compartilhado) `APP=https://<app>` e `CRON_SECRET=<o valor>`.

1. **Login e página pública respondem:**

   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" $APP/login           # 200
   curl -s -o /dev/null -w "%{http_code}\n" $APP/barbearia-do-ze   # 200 (depois do seed)
   ```

2. **Rota do worker, sem e com o segredo:**

   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" -X POST $APP/api/cron/jobs                                  # 401
   curl -s -X POST -H "Authorization: Bearer $CRON_SECRET" $APP/api/cron/jobs                          # {"claimed":N,"completed":N,"failed":0}
   curl -s -o /dev/null -w "%{http_code}\n" $APP/api/cron/jobs                                          # 405
   ```

3. **O cron está agendado e rodando.** No SQL Editor do Supabase:

   ```sql
   select jobid, jobname, schedule, active from cron.job;   -- agendei-jobs-worker, '* * * * *', true

   select runid, status, return_message, start_time
     from cron.job_run_details order by start_time desc limit 5;   -- status succeeded
   ```

4. **O pg_net está entregando as requisições** (a resposta fica em `net._http_response`, por algumas horas):

   ```sql
   select id, status_code, content, error_msg, created
     from net._http_response order by created desc limit 5;   -- status_code 200
   ```

   Se `status_code` for 401, o `agendei_cron_secret` do Vault não bate com o `CRON_SECRET` da Vercel. Se for `null` com `error_msg`, o app está fora do ar ou a `agendei_app_url` está errada.

5. **Fila saudável:**

   ```sql
   select count(*) filter (where done_at is null and failed_at is null) as pendentes,
          count(*) filter (where failed_at is not null)                  as mortos
     from public.jobs;
   ```

   `pendentes` deve cair para perto de zero a cada minuto. `mortos` acima de zero merece olhar: `select id, type, last_error from public.jobs where failed_at is not null order by created_at desc limit 20;`.

---

## 4. Conta e negócio de demonstração

Rode **do seu terminal**, apontando para produção. O script lê `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `DEMO_OWNER_EMAIL` e `DEMO_OWNER_PASSWORD` do ambiente (ou de `.env.local`; as variáveis do ambiente têm precedência):

```bash
SUPABASE_URL=https://<ref>.supabase.co \
SUPABASE_SECRET_KEY='<sb_secret_...>' \
DATABASE_URL='postgresql://postgres.<ref>:<senha>@<host-do-pooler>:6543/postgres' \
DEMO_OWNER_EMAIL='<email-do-dono-demo>' \
DEMO_OWNER_PASSWORD='<senha-demo>' \
pnpm seed:demo
```

É idempotente: pode rodar de novo quando quiser. Ele cria ou atualiza o dono demo (com senha, e-mail confirmado), o negócio `barbearia-do-ze` (fuso `America/Sao_Paulo`, 2 profissionais, 3 serviços, seg–sáb 09–18) e recria as reservas demo relativas a hoje. Só apaga reservas cujo e-mail termina em `@demo.agendei.app` e os jobs dessas reservas; reservas reais de visitantes ficam intactas.

Depois, confira:

- `$APP/barbearia-do-ze` mostra os serviços e os horários.
- `$APP/login` mostra o botão **Entrar com a conta de demonstração**, que leva a `/painel/agenda`.

Sobre as reservas demo: elas geram confirmação e lembrete como qualquer reserva. Com a ConsoleMailer, isso só vai para o log. Quando o Resend estiver ligado, esses e-mails vão para `@demo.agendei.app` (domínio que não recebe e-mail). Leia a nota da seção 6 antes de ligar o envio.

---

## 5. Rollback e operação

**Rollback do app:** no painel da Vercel, Deployments → escolha o deploy anterior → *Promote to Production*. Ou pela CLI: `vercel rollback <url-do-deploy-anterior>`.

**Parar o worker** (sem derrubar o app): no SQL Editor:

```sql
select cron.unschedule('agendei-jobs-worker');
```

Para voltar: rode de novo a migration `20261111000400_cron_worker.sql` no SQL Editor (é reaplicável; ela recria o agendamento). Ou, mais simples, apague os segredos (`delete from vault.secrets where name in ('agendei_app_url', 'agendei_cron_secret');`): o `trigger_jobs_worker()` vira no-op e nada é enviado.

**Migrations são só para a frente.** Não edite uma migration já aplicada. Para desfazer um schema, crie uma nova migration que desfaz a mudança.

**Trocar `BOOKING_TOKEN_SECRET`** invalida todos os links de cancelar/remarcar já enviados. Só troque se houver vazamento, e avise os clientes.

**Checagens de saúde** (além da seção 3):

- Supabase → Logs (API e Postgres): erros 5xx ou `permission denied` em RPC.
- Vercel → Logs da função `/api/cron/jobs`: as linhas `[cron/jobs] erro em ...` indicam job que falhou (ele volta com backoff, até 5 tentativas).
- Em produção o `ConsoleMailer` loga cada e-mail: `[email] para=... assunto=...`. Se essas linhas aparecem, a fila está andando.

---

## 6. Como ligar o Resend depois

Hoje o envio é só log (`createMailer()` escolhe o `ConsoleMailer` quando `RESEND_API_KEY` está vazia). Para enviar de verdade:

1. Crie a conta no Resend e adicione o domínio do remetente (ex.: `agendei.app` ou um domínio seu). O Resend mostra os registros DNS de **SPF** e **DKIM** (e, se quiser, **DMARC**). Adicione-os no provedor do domínio e espere a verificação aparecer como *Verified*.
2. Crie uma API key com permissão de envio.
3. Na Vercel, adicione em **Production**:
   - `RESEND_API_KEY`: a chave do passo 2.
   - `EMAIL_FROM`: remetente no domínio verificado, ex.: `Agendei <avisos@agendei.app>`. Sem ele, `createMailer()` lança erro.
4. Faça um novo deploy (`vercel deploy --prod`). A rota passa a usar o `ResendMailer`, com a chave de idempotência do job, então um reenvio do mesmo job não duplica o e-mail.
5. Teste: faça uma reserva real com seu e-mail e confira a confirmação na caixa de entrada (e o status em Resend → Emails).

**Atenção antes de ligar:** as reservas demo usam o domínio `@demo.agendei.app`, que não recebe e-mail. Com o Resend ligado, o worker tentará enviar para esses endereços e vai acumular falhas (depois, mortos). Antes de ligar, faça uma das duas coisas: troque o domínio dos clientes demo no `scripts/seed-demo.ts` por um que você controle e rode o seed de novo, ou apague os jobs pendentes das reservas demo (`delete from public.jobs where done_at is null and payload->>'booking_id' in (select id::text from public.bookings where customer_email like '%@demo.agendei.app');`).
