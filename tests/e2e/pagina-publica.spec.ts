import { expect, test as base } from "@playwright/test";
import { apagarNegocio, criarNegocio, sql, type Negocio } from "./helpers/banco";
import { VIEWPORT_CELULAR } from "./helpers/reserva";

const test = base.extend<{ negocio: Negocio }>({
  negocio: async ({}, aplicar) => {
    const negocio = await criarNegocio({ rotulo: "dono-vitrine" });
    try {
      await aplicar(negocio);
    } finally {
      await apagarNegocio(negocio);
    }
  },
});

test.use({ viewport: VIEWPORT_CELULAR });

const semOverflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test("o bilhete principal leva aos dados com o próximo horário já escolhido", async ({ page, negocio }) => {
  await page.goto(`/${negocio.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: negocio.nome })).toBeVisible();
  await expect(page.getByText(/^(Aberto até|Fechado, abre)/)).toBeVisible();
  await expect(page.getByText(/avaliaç|estrelas/i)).toHaveCount(0);
  expect(await semOverflow(page)).toBe(true);

  await page.getByRole("link", { name: /^Reservar / }).click();
  await expect(page.getByRole("heading", { name: "Seus dados" })).toBeVisible();
  await expect(page).toHaveURL(/servico=.+&profissional=.+&dia=.+&inicio=/);
});

test("sem vaga, o bilhete aponta para a escolha de serviço", async ({ page, negocio }) => {
  await sql()`
    insert into public.time_off (staff_id, period)
    select id, tstzrange(now() - interval '1 day', now() + interval '20 days') from public.staff
    where business_id = ${negocio.id}::uuid`;
  await page.goto(`/${negocio.slug}`);
  await expect(page.getByText("Sem vaga nos próximos 14 dias")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Reservar / })).toHaveCount(0);
  await page.getByRole("link", { name: /Escolher um serviço/ }).click();
  await expect(page).toHaveURL(/#servicos$/);
  await expect(page.getByRole("heading", { name: "Agende um horário" })).toBeInViewport();
  expect(await semOverflow(page)).toBe(true);
});

test("sem serviços, a página mostra um estado digno", async ({ page, negocio }) => {
  await sql()`update public.services set active = false where business_id = ${negocio.id}::uuid`;
  await page.goto(`/${negocio.slug}`);
  await expect(page.getByText("Este negócio ainda não tem serviços disponíveis.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Reservar / })).toHaveCount(0);
  expect(await semOverflow(page)).toBe(true);
});

test("slug inexistente responde 404, mostra não encontrado e não é indexado", async ({ page }) => {
  const resposta = await page.goto("/nao-existe-este-negocio");
  expect(resposta?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
  await expect(page.getByRole("link", { name: /^Reservar / })).toHaveCount(0);
});

test("confirmação de um negócio inexistente responde 404", async ({ request }) => {
  const confirmado = await request.get("/nao-existe-este-negocio/confirmado");
  expect(confirmado.status()).toBe(404);
  const profundo = await request.get("/nao/existe/aqui");
  expect(profundo.status()).toBe(404);
});

test("negócio existente segue 200 na página pública e na confirmação", async ({ request, negocio }) => {
  expect((await request.get(`/${negocio.slug}`)).status()).toBe(200);
  expect((await request.get(`/${negocio.slug}/confirmado`)).status()).toBe(200);
});

test("movimento reduzido desliga a entrada do bilhete", async ({ page, negocio }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/${negocio.slug}`);
  const entrada = page.locator(".vitrine-entrada").first();
  await expect(entrada).toBeVisible();
  expect(await entrada.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
});
