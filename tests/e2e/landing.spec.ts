import { expect, test } from "@playwright/test";

test("landing carrega com a marca, o título e os dois CTAs", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Agenda online para negócios de horário marcado" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Agendei, início" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver a página da Navalha do Odair" }).first()).toHaveAttribute("href", "/navalha-do-odair");
  await expect(page.getByRole("link", { name: "Entrar no painel de demonstração" }).first()).toHaveAttribute("href", "/login");
});

test("CTAs levam aos destinos certos", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Entrar no painel de demonstração" }).first().click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/");
  await page.getByRole("link", { name: "Ver a página da Navalha do Odair" }).first().click();
  await expect(page).toHaveURL(/\/navalha-do-odair$/);
});

test("landing não tem overflow horizontal em 375px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const { largura, janela } = await page.evaluate(() => ({
    largura: document.documentElement.scrollWidth,
    janela: window.innerWidth,
  }));
  expect(largura).toBeLessThanOrEqual(janela);
});

test("rota inexistente mostra a 404 em português, com a marca, noindex e volta ao início", async ({ page }) => {
  await page.goto("/pagina-que-nao-existe-e2e");
  // Com cacheComponents o status fica 200 (ver a pendência no PR). Por isso o teste confirma o
  // `noindex` que o Next injeta na página de 404, o que impede a indexação.
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.getByRole("heading", { level: 1, name: "Página não encontrada" })).toBeVisible();
  await expect(page.getByText("This page could not be found.")).toHaveCount(0);

  await page.getByRole("link", { name: "Voltar ao início" }).click();
  await expect(page).toHaveURL(/\/$/);
});
