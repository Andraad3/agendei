# Migração: Supabase → Postgres puro + Docker Compose

Decisão do usuário (2026-11-10): o Agendei deixa de usar o Supabase e roda em produção com `docker compose up` num servidor. Nada foi para produção antes, então as migrations do Supabase são substituídas por uma **base nova** em `db/migrations/`.

## Decisões fixas

| Tema | Antes (Supabase) | Agora |
|---|---|---|
| Banco | Supabase local/Cloud | Postgres 17 (imagem oficial) no compose |
| Migrations | `supabase/migrations/` + CLI | `db/migrations/*.sql` + `scripts/migrate.ts` (tabela `schema_migrations`, advisory lock, um arquivo por transação) |
| Acesso a dados | `supabase-js` (PostgREST) | driver `postgres` (porsager) em `lib/db/` |
| Login | magic link (Supabase Auth) | **e-mail + senha** próprios: `users` (hash argon2id), `sessions` (token aleatório no cookie httpOnly, só o hash no banco) |
| Multi-tenant | RLS com `auth.uid()` e papéis `anon`/`authenticated` | **RLS mantido**: o app conecta como `agendei_app` e cada operação roda numa transação com `SET LOCAL ROLE` (`agendei_anon`, `agendei_owner`, `agendei_worker`) e `set_config('app.user_id', ..., true)`; as policies usam `app.current_user_id()` |
| Tempo real | Supabase Realtime | `pg_notify` por trigger em `bookings` (só ids, sem dados de cliente) → `LISTEN` no servidor Next → **SSE** para a agenda do dono |
| Worker de jobs | pg_cron + pg_net → rota | serviço `worker` no compose (`runWorker` em loop) |
| E-mail | Resend / log | `ConsoleMailer` (log) por padrão; Resend se `RESEND_API_KEY` |
| HTTPS | Vercel | **Caddy** no compose com certificado automático (`DOMAIN`) |

## Papéis do banco

- `postgres` (superusuário): só migrations.
- `agendei_app` (LOGIN, senha por env): é o que o app e o worker usam. Sozinho não tem privilégio nenhum em tabelas (falha fechada); é membro dos três papéis abaixo e troca com `SET LOCAL ROLE`.
- `agendei_anon` (NOLOGIN): página pública. Mesmos limites do antigo `anon` (colunas explícitas, RPCs públicas).
- `agendei_owner` (NOLOGIN): painel. Mesmas policies do antigo `authenticated`, com `app.current_user_id()`.
- `agendei_worker` (NOLOGIN): fila de jobs, leitura para e-mails, e as operações por token (cancelar/remarcar) depois que o servidor verificou o HMAC — substitui o antigo `service_role`.

Helpers em `lib/db/client.ts`: `withAnon(fn)`, `withOwner(userId, fn)`, `withWorker(fn)`; cada um abre uma transação, troca o papel e devolve o resultado de `fn(sql)`.

## Fases (cada tarefa = um worker do Orca, base `migra-postgres`)

- ✅ **P0 Fundação** (concluída, sozinha): compose de dev só com Postgres, migrations novas, migrador, `lib/db/client.ts`, `lib/auth/` (senha e sessão), trigger de `pg_notify`, testes de integração do banco portados.
- ✅ **P1 (concluída, paralelas):** P1a painel + login; P1b página pública + reserva + cancelar/remarcar; P1c tempo real por SSE.
- ✅ **P2 Produção** (concluída, sozinha): Dockerfile, `compose.yml` (postgres, migrate, app, worker, caddy), remoção do Supabase, CI, seed de demo, E2E, README/DEPLOY.

Depois do P2, a branch `migra-postgres` entra na `main`.
