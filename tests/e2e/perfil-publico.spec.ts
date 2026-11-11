import { expect, test } from "./fixtures";
import { sql } from "./helpers/banco";

test("dono configura bio e links exibidos na página pública", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar com a conta de demonstração" }).click();
  await page.waitForURL(/\/painel\/agenda/);
  const [negocio] = await sql()<{ slug: string }[]>`select slug from public.businesses where owner_id = (select id from public.users where email = 'demo-e2e@example.test')`;
  await page.goto("/painel/configuracoes");
  await page.getByLabel("Bio").fill("Um espaço acolhedor para cuidar do seu visual.");
  await page.getByLabel("WhatsApp").fill("(11) 99999-8888");
  await page.getByLabel("Instagram").fill("@negocioe2e");
  await page.getByRole("button", { name: "Salvar configurações" }).click();
  await expect(page.getByRole("status")).toContainText("Configurações salvas");

  await page.goto(`/${negocio.slug}`);
  await expect(page.getByText("Um espaço acolhedor para cuidar do seu visual.")).toBeVisible();
  await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/5511999998888");
  await expect(page.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://instagram.com/negocioe2e");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
