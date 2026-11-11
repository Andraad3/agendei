import { type Page } from "@playwright/test";

/** Login do dono pela tela /login: e-mail e senha, como o dono faz. */
export async function entrarComSenha(page: Page, email: string, senha: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/painel/);
}

/** Cadastro de um dono novo pela tela /cadastro. Ao terminar, cai no painel (onboarding). */
export async function cadastrarDono(page: Page, email: string, senha: string) {
  await page.goto("/cadastro");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  // O rótulo "Senha" traz a dica "Pelo menos 8 caracteres." no nome acessível: ancora no início.
  await page.getByLabel(/^Senha/).fill(senha);
  await page.getByLabel("Repita a senha").fill(senha);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await page.waitForURL(/\/painel/);
}
