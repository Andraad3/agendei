import { expect, type Page } from "@playwright/test";
import { esperarLinkMagico } from "./mailpit";

/**
 * Login do dono pela UI: /login -> e-mail -> link do Mailpit -> /auth/callback -> /painel.
 * O link é aberto no mesmo contexto do navegador, porque o PKCE guarda o verificador em cookie.
 */
export async function entrarComMagicLink(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Receber link de acesso" }).click();
  await expect(page.getByRole("status")).toContainText("Enviamos um link de acesso");

  const link = await esperarLinkMagico(email);
  await page.goto(link);
  await page.waitForURL(/\/painel/);
}
