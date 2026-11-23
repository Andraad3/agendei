import { expect, test, type Page } from "@playwright/test";

// Casca do painel (T10): ações rápidas, menu de conta, gaveta no celular e o painel do
// profissional sem itens do dono. Usa as contas de demonstração criadas no globalSetup.

async function entrarComoDono(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar com a conta de demonstração" }).click();
  await page.waitForURL(/\/painel\/agenda/);
}

test.describe("casca do painel", () => {
  test("dono: copia o link da página, abre o menu de conta e sai", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await entrarComoDono(page);

    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

    // Repete o clique até a página hidratar (antes disso o botão ainda não tem ação).
    await expect(async () => {
      await page.getByRole("button", { name: "Copiar link da página" }).click();
      await expect(page.getByText("Link da página copiado.").first()).toBeVisible({ timeout: 1500 });
    }).toPass();
    const copiado = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiado).toMatch(/\/e2e-demo-painel$/);
    await expect(page.getByRole("link", { name: "Abrir página pública" })).toHaveAttribute("target", "_blank");

    await page.getByRole("button", { name: "Menu da conta" }).click();
    await expect(page.getByRole("menuitem", { name: "Ver página pública" })).toBeVisible();
    await expect(page.getByRole("menu").getByText(process.env.DEMO_OWNER_EMAIL!)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await page.getByRole("button", { name: "Menu da conta" }).click();
    await page.getByRole("menuitem", { name: "Sair" }).click();
    await page.waitForURL(/\/login/);
  });

  test("celular: gaveta acessível, Esc fecha e devolve o foco, sem overflow", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await entrarComoDono(page);

    const abrir = page.getByRole("button", { name: "Abrir menu" });
    await abrir.click();
    const gaveta = page.getByRole("dialog", { name: "Menu do painel" });
    await expect(gaveta).toBeVisible();
    await expect(gaveta.getByRole("link", { name: "Agenda", exact: true })).toBeFocused();
    for (const link of await gaveta.getByRole("link").all()) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    }

    await page.keyboard.press("Escape");
    await expect(gaveta).toHaveCount(0);
    await expect(abrir).toBeFocused();

    await abrir.click();
    await page.mouse.click(360, 400); // fundo
    await expect(gaveta).toHaveCount(0);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("profissional: mesma casca, só com a navegação dele", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Entrar como profissional (demo)" }).click();
    await page.waitForURL(/\/profissional\/agenda/);

    const menu = page.getByRole("navigation", { name: "Painel" });
    await expect(menu.getByRole("link", { name: "Meu perfil" })).toBeVisible();
    for (const dono of ["Serviços", "Profissionais", "Desempenho", "Configurações"]) {
      await expect(menu.getByRole("link", { name: dono, exact: true })).toHaveCount(0);
    }
    await expect(page.getByRole("button", { name: "Copiar link da página" })).toBeVisible();
    await page.getByRole("button", { name: "Menu da conta" }).click();
    await expect(page.getByRole("menuitem", { name: "Sair" })).toBeVisible();
  });
});
