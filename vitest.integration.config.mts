import { defineConfig } from "vitest/config";

// Testes de integração com o Supabase local (pnpm db:start && pnpm db:reset).
// Ficam fora do `pnpm test`, que roda só os testes de unidade.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
