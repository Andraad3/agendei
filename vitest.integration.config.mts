import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Testes de integração com o Supabase local (pnpm db:start && pnpm db:reset).
// Ficam fora do `pnpm test`, que roda só os testes de unidade.
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      // `lib/db/*` importa `server-only`, que só funciona dentro do Next. Aqui vira um módulo vazio.
      "server-only": fileURLToPath(new URL("./tests/integration/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
