# Agendei

[![CI](https://github.com/andraad3/agendei/actions/workflows/ci.yml/badge.svg)](https://github.com/andraad3/agendei/actions/workflows/ci.yml)

Agendamento online para pequenos negócios: uma página pública de reservas, uma agenda em tempo real e lembretes automáticos, sem reservas duplicadas.

> Em construção. O escopo está em [`docs/ESCOPO.md`](docs/ESCOPO.md) e o plano de tarefas em [`docs/PLANO.md`](docs/PLANO.md).

## Rodando localmente

Requisitos: Node 24, pnpm e Docker (para o Supabase local).

```bash
pnpm install
cp .env.example .env.local
pnpm db:start        # sobe o Supabase local (Postgres, Auth, Realtime, Studio)
pnpm dev             # http://localhost:3000
```

| Script | O que faz |
|---|---|
| `pnpm dev` | Servidor de desenvolvimento do Next.js |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Gera os tipos de rota do Next e roda `tsc --noEmit` |
| `pnpm test` | Testes de unidade (Vitest) |
| `pnpm test:db` | Testes de integração com o Supabase local: RLS, concorrência, Realtime e cancelar/remarcar (exige `pnpm db:start` e `pnpm db:reset`) |
| `pnpm test:e2e` | Testes E2E com Playwright (só Chromium; a página pública roda em viewport de celular). Sobe o app em `localhost:3000` (build + start) e usa o Supabase local e o Mailpit. Na primeira vez, rode `pnpm exec playwright install chromium` |
| `pnpm db:start` / `db:stop` / `db:reset` / `db:status` | Supabase local via CLI (`pnpm exec supabase ...`) |
| `pnpm db:types` | Regera `lib/db/types.ts` a partir do banco local (rodar após mudar uma migration) |
| `pnpm worker` | Worker da fila de jobs em loop (e-mails de confirmação e lembrete). `Ctrl+C` para parar |
| `pnpm worker:once` | Uma passada do worker e sai |

## Worker e e-mails

As reservas enfileiram os e-mails no próprio Postgres (tabela `jobs`), na mesma transação do insert: a reserva e os jobs nascem juntos ou não nascem. O trigger cria `send_confirmation` (na hora) e `send_reminder` (24 h antes; reservas com menos de 24 h de antecedência não têm lembrete). O worker consome a fila com `FOR UPDATE SKIP LOCKED`, tenta de novo com backoff exponencial (30 s, 60 s, 120 s... até 1 h) e mata o job após 5 tentativas.

**Garantia:** at-least-once com idempotência. Se o worker morrer no meio de um job, o lock expira e o job é reprocessado; por isso o `idempotency_key` do job é repassado ao Resend como chave de idempotência, e o segundo envio é descartado pelo provedor. Veja o cabeçalho de `tests/integration/jobs.test.ts`.

Variáveis de e-mail (`.env.local`):

| Variável | Uso |
|---|---|
| `RESEND_API_KEY` | Chave do Resend. Vazia: os e-mails só são logados no console |
| `EMAIL_FROM` | Remetente (obrigatório junto com `RESEND_API_KEY`) |
| `APP_URL` | Origem pública da aplicação, usada nos links dos e-mails (padrão `http://localhost:3000`) |
| `DATABASE_URL` | Conexão do worker com o Postgres (padrão: Supabase local) |

Os templates ficam em `emails/` (React Email), em português.

## Estrutura

```
app/                  rotas (Next.js App Router)
lib/                  regras de domínio como funções puras + testes (*.test.ts)
lib/db/               acesso ao banco (Supabase)
supabase/migrations/  migrations SQL
tests/                testes de integração e E2E
```
