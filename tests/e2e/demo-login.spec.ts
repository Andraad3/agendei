import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { sql } from "./helpers/banco";

// Conta de demonstração do painel (T9): o botão de /login entra com DEMO_OWNER_EMAIL e
// DEMO_OWNER_PASSWORD do servidor. O playwright.config define essas variáveis para o servidor
// do teste; aqui o dono é criado (ou tem a senha atualizada) com esses mesmos valores.

const EMAIL = process.env.DEMO_OWNER_EMAIL!;
const SENHA = process.env.DEMO_OWNER_PASSWORD!;
const SLUG = "e2e-demo-painel";
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY ?? "CHAVE_LOCAL_DO_SUPABASE_REMOVIDA";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";

async function garantirDonoDemo() {
  const admin = createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const banco = sql();
  const [existente] = await banco<{ id: string }[]>`select id from auth.users where email = ${EMAIL}`;
  let donoId: string;
  if (existente) {
    const { error } = await admin.auth.admin.updateUserById(existente.id, { password: SENHA, email_confirm: true });
    if (error) throw new Error(`updateUserById: ${error.message}`);
    donoId = existente.id;
  } else {
    const { data, error } = await admin.auth.admin.createUser({ email: EMAIL, password: SENHA, email_confirm: true });
    if (error || !data.user) throw new Error(`createUser: ${error?.message}`);
    donoId = data.user.id;
  }

  // Um negócio para o painel ter o que mostrar (a agenda abre direto, sem onboarding).
  const [negocio] = await banco<{ id: string }[]>`select id from public.businesses where owner_id = ${donoId}::uuid`;
  if (!negocio) {
    await banco`
      insert into public.businesses (owner_id, name, slug, timezone)
      values (${donoId}::uuid, 'Negócio de demonstração (E2E)', ${SLUG}, 'America/Sao_Paulo')
      on conflict (slug) do nothing`;
  }
}

test.describe("conta de demonstração no login", () => {
  test.beforeAll(async () => {
    await garantirDonoDemo();
  });

  test("o botão entra direto no painel, sem e-mail nem senha no formulário", async ({ page }) => {
    await page.goto("/login");

    const botao = page.getByRole("button", { name: "Entrar com a conta de demonstração" });
    await expect(botao).toBeVisible();
    await botao.click();

    await page.waitForURL(/\/painel\/agenda/);
    await expect(page.getByRole("navigation", { name: "Painel" })).toBeVisible();
    await expect(page.getByText("ao vivo")).toBeVisible({ timeout: 20_000 });
  });

  test("a senha da demonstração nunca vai para o navegador", async ({ page }) => {
    const respostas: string[] = [];
    page.on("response", async (res) => {
      try {
        respostas.push(await res.text());
      } catch {
        // respostas sem corpo textual (imagens, redirecionamentos) não interessam
      }
    });

    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Entrar com a conta de demonstração" })).toBeVisible();
    expect(await page.content()).not.toContain(SENHA);

    await page.getByRole("button", { name: "Entrar com a conta de demonstração" }).click();
    await page.waitForURL(/\/painel\/agenda/);

    for (const corpo of respostas) {
      expect(corpo).not.toContain(SENHA);
    }
  });
});
