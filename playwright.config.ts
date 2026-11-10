import { defineConfig, devices } from "@playwright/test";

// Segredo do link de cancelar/remarcar. Fora de produção o app já usa um fallback fixo, mas
// `pnpm start` roda com NODE_ENV=production, que exige a variável. O teste assina os tokens
// com o mesmo valor, então ele é definido aqui (antes de o runner subir o servidor e os workers).
process.env.BOOKING_TOKEN_SECRET ??= "e2e-booking-token-secret-nao-usar-em-producao";

const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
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
    command: process.env.CI ? "pnpm start" : "pnpm build && pnpm start",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      BOOKING_TOKEN_SECRET: process.env.BOOKING_TOKEN_SECRET,
    },
  },
});
