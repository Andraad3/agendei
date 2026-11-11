import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { defineConfig } from "vitest/config";

// Testes de banco (Postgres de dev, porta 5433). Ficam fora do `pnpm test`, que roda só a unidade.
//   pnpm db:up && pnpm test:db
const require = createRequire(import.meta.url);

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      // `server-only` lança fora do Next. Aqui vira o módulo vazio do próprio pacote, para que
      // lib/db/* e as actions possam ser importados pelos testes.
      "server-only": join(dirname(require.resolve("server-only")), "empty.js"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    globalSetup: ["tests/db/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
