import { execSync } from "node:child_process";
import { hashPassword } from "@/lib/auth/password";
import { sql } from "./helpers/banco";

/**
 * Antes da suíte: aplica as migrations pendentes (o mesmo `pnpm db:migrate` da dev) e garante a
 * conta de demonstração do painel (DEMO_OWNER_EMAIL / DEMO_OWNER_PASSWORD, ver playwright.config).
 * Criada só se não existir: a suíte roda em paralelo e nunca troca a senha de uma conta.
 */
export default async function globalSetup() {
  execSync("pnpm db:migrate", {
    stdio: "inherit",
    env: { ...process.env, APP_DB_PASSWORD: process.env.APP_DB_PASSWORD ?? "agendei_app" },
  });

  const email = process.env.DEMO_OWNER_EMAIL;
  const senha = process.env.DEMO_OWNER_PASSWORD;
  if (!email || !senha) throw new Error("globalSetup: DEMO_OWNER_EMAIL e DEMO_OWNER_PASSWORD são obrigatórios");

  const banco = sql();
  await banco`
    insert into public.users (email, password_hash)
    values (${email.trim().toLowerCase()}, ${await hashPassword(senha)})
    on conflict (email) do nothing`;
  const [dono] = await banco<{ id: string }[]>`select id from public.users where email = ${email.trim().toLowerCase()}`;
  await banco`
    insert into public.businesses (owner_id, name, slug, timezone)
    values (${dono.id}::uuid, 'Negócio de demonstração (E2E)', 'e2e-demo-painel', 'America/Sao_Paulo')
    on conflict (slug) do nothing`;
}
