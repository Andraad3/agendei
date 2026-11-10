# Agendei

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
| `pnpm test:db` | Testes de integração com o Supabase local: RLS e concorrência (exige `pnpm db:start` e `pnpm db:reset`) |
| `pnpm db:start` / `db:stop` / `db:reset` / `db:status` | Supabase local via CLI (`pnpm exec supabase ...`) |
| `pnpm db:types` | Regera `lib/db/types.ts` a partir do banco local (rodar após mudar uma migration) |

## Estrutura

```
app/                  rotas (Next.js App Router)
lib/                  regras de domínio como funções puras + testes (*.test.ts)
lib/db/               acesso ao banco (Supabase)
supabase/migrations/  migrations SQL
tests/                testes de integração e E2E
```
