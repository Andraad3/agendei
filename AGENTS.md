# Instruções para agentes

- Antes de qualquer coisa, leia `docs/ESCOPO.md`, `docs/PLANO.md` e `docs/MIGRACAO-POSTGRES.md` (o projeto saiu do Supabase: vale o que está neste último). Cada worktree executa **uma** tarefa; não avance para outras.
- Stack: Next.js (App Router) + TypeScript + Tailwind + PostgreSQL (driver `postgres`) + Zod + Vitest + Playwright, em produção via Docker Compose. Gerenciador de pacotes: pnpm.
- Regras do domínio ficam em `lib/` como funções puras e testadas; a UI e as actions só orquestram.
- Datas: sempre `timestamptz`/UTC no banco; converta para o fuso do negócio apenas na borda.
- Toda mudança de banco vira uma migration em `db/migrations/`; nunca edite uma migration já mergeada na `main` (a base nova da migração para Postgres é a única exceção, feita antes de qualquer produção).
- A tarefa só está pronta quando `pnpm lint`, `pnpm typecheck` e `pnpm test` passam.
- Commits pequenos, em português, no formato `tipo: descrição` (feat, fix, test, chore, docs).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
