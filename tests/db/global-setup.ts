import { execSync } from "node:child_process";

/**
 * Roda antes da suíte de banco: aplica as migrations pendentes no banco de testes
 * (o mesmo `pnpm db:migrate` da dev). Exige o Postgres de dev de pé (`pnpm db:up`).
 */
export default function setup() {
  execSync("pnpm db:migrate", {
    stdio: "inherit",
    env: { ...process.env, APP_DB_PASSWORD: process.env.APP_DB_PASSWORD ?? "agendei_app" },
  });
}
