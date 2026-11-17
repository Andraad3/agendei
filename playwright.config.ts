import { defineConfig, devices } from "@playwright/test";

// Segredo do link de cancelar/remarcar. Fora de produção o app já usa um fallback fixo, mas
// `pnpm start` roda com NODE_ENV=production, que exige a variável. O teste assina os tokens
// com o mesmo valor, então ele é definido aqui (antes de o runner subir o servidor e os workers).
process.env.BOOKING_TOKEN_SECRET ??= "e2e-booking-token-secret-nao-usar-em-producao";

// Segredo do identificador de visitante (Desempenho, E5). `pnpm start` roda com NODE_ENV=production,
// que exige a variável (instrumentation.ts derruba o boot sem ela).
process.env.ANALYTICS_SECRET ??= "e2e-analytics-secret-nao-usar-em-producao";

// Conta de demonstração do painel (botão em /login, ver app/login/demo-access.tsx). O spec
// demo-login cria esse dono com esta senha; o servidor do teste recebe as mesmas variáveis.
process.env.DEMO_OWNER_EMAIL ??= "demo-e2e@example.test";
process.env.DEMO_OWNER_PASSWORD ??= "demo-e2e-senha-nao-usar-em-producao";

// Conta de demonstração do profissional (botão "Entrar como profissional (demo)" em /login). O
// global-setup cria a conta e a liga a um profissional do negócio de demonstração.
process.env.DEMO_STAFF_EMAIL ??= "profissional-demo-e2e@example.test";
process.env.DEMO_STAFF_PASSWORD ??= "profissional-demo-e2e-nao-usar-em-producao";

// Porta do servidor de teste. 3000 por padrão; E2E_PORT troca quando outra coisa já ocupa a 3000
// (com reuseExistingServer, o Playwright reaproveitaria o servidor que estiver lá).
const PORT = Number(process.env.E2E_PORT ?? 3000);
const BASE_URL = `http://localhost:${PORT}`;

// Banco do app (agendei_app, como em produção). Os testes usam DATABASE_ADMIN_URL (ver tests/e2e/helpers/banco.ts).
const DATABASE_URL = process.env.DATABASE_URL ?? "postgresql://agendei_app:agendei_app@127.0.0.1:5433/agendei";

export default defineConfig({
  testDir: "./tests/e2e",
  // Aplica as migrations e garante a conta de demonstração (ver tests/e2e/global-setup.ts).
  globalSetup: "./tests/e2e/global-setup.ts",
  // Cada teste cria os próprios dados (negócio, e-mails e slugs aleatórios): podem rodar em paralelo.
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    // No CI o build já foi feito por um passo anterior; localmente, builda antes de subir.
    command: process.env.CI ? `pnpm start -p ${PORT}` : `pnpm build && pnpm start -p ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      DATABASE_URL,
      APP_URL: BASE_URL,
      BOOKING_TOKEN_SECRET: process.env.BOOKING_TOKEN_SECRET,
      ANALYTICS_SECRET: process.env.ANALYTICS_SECRET,
      DEMO_OWNER_EMAIL: process.env.DEMO_OWNER_EMAIL,
      DEMO_OWNER_PASSWORD: process.env.DEMO_OWNER_PASSWORD,
      DEMO_STAFF_EMAIL: process.env.DEMO_STAFF_EMAIL,
      DEMO_STAFF_PASSWORD: process.env.DEMO_STAFF_PASSWORD,
      // Fotos de perfil no disco, num diretório próprio dos testes (gitignored em .data/).
      STORAGE_DRIVER: "local",
      STORAGE_LOCAL_DIR: ".data/e2e-uploads",
    },
  },
});
