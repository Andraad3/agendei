# Instruções para agentes

- Antes de qualquer coisa, leia `docs/ESCOPO.md` e `docs/PLANO.md`. Cada worktree executa **uma** tarefa (T0–T9); não avance para outras.
- Stack: Next.js (App Router) + TypeScript + Tailwind + Supabase + Zod + Vitest + Playwright. Gerenciador de pacotes: pnpm.
- Regras do domínio ficam em `lib/` como funções puras e testadas; a UI e as actions só orquestram.
- Datas: sempre `timestamptz`/UTC no banco; converta para o fuso do negócio apenas na borda.
- Toda mudança de banco vira uma migration em `supabase/migrations/`; nunca edite uma migration já mergeada.
- A tarefa só está pronta quando `pnpm lint`, `pnpm typecheck` e `pnpm test` passam.
- Commits pequenos, em português, no formato `tipo: descrição` (feat, fix, test, chore, docs).
