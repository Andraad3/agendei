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

  await garantirContaDoProfissionalDemo();
}

/**
 * Conta do profissional de demonstração (E1): entra com DEMO_STAFF_EMAIL / DEMO_STAFF_PASSWORD e
 * fica ligada a um profissional do negócio de demonstração. Criada só se faltar.
 */
async function garantirContaDoProfissionalDemo() {
  const email = process.env.DEMO_STAFF_EMAIL;
  const senha = process.env.DEMO_STAFF_PASSWORD;
  if (!email || !senha) throw new Error("globalSetup: DEMO_STAFF_EMAIL e DEMO_STAFF_PASSWORD são obrigatórios");

  const banco = sql();
  const normalizado = email.trim().toLowerCase();
  await banco`
    insert into public.users (email, password_hash)
    values (${normalizado}, ${await hashPassword(senha)})
    on conflict (email) do nothing`;
  const [conta] = await banco<{ id: string }[]>`select id from public.users where email = ${normalizado}`;
  await banco`
    insert into public.staff (business_id, name, email, active, user_id)
    select b.id, 'Profissional demo (E2E)', ${normalizado}, true, ${conta.id}::uuid
    from public.businesses b
    where b.slug = 'e2e-demo-painel'
      and not exists (select 1 from public.staff s where s.user_id = ${conta.id}::uuid)`;
}
