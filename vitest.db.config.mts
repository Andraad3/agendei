import { defineConfig } from "vitest/config";

// Testes de banco (Postgres de dev, porta 5433). Ficam fora do `pnpm test`, que roda só a unidade.
//   pnpm db:up && pnpm test:db
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    globalSetup: ["tests/db/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
