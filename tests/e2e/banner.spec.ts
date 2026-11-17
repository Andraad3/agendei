import path from "node:path";
import { expect, test as base } from "@playwright/test";
import { apagarNegocio, criarNegocio, type Negocio } from "./helpers/banco";
import { entrarComSenha } from "./helpers/sessao";

// Banner de fundo (E4): o dono envia e remove pelas Configurações (com a prévia ao vivo), e a página
// pública mostra a foto de fundo. Armazenamento local (STORAGE_DRIVER=local, ver playwright.config.ts):
// a imagem sai da rota /arquivos/negocios/<id>/banner/... com status 200.

const BANNER = path.join(__dirname, "fixtures", "banner-fundo.jpg");
/** Imagem de banner servida pelo app (só o banner tem /banner/ no caminho). */
const SELETOR_BANNER = 'img[src*="/arquivos/negocios/"][src*="/banner/"]';

const test = base.extend<{ negocio: Negocio }>({
  negocio: async ({}, aplicar) => {
    const negocio = await criarNegocio({ rotulo: "dono-banner" });
    try {
      await aplicar(negocio);
    } finally {
      await apagarNegocio(negocio);
    }
  },
});

test.describe("banner de fundo", () => {
  test("dono envia o banner (prévia ao vivo), a página pública mostra o fundo, e remover tira a imagem", async ({ page, negocio }) => {
    await entrarComSenha(page, negocio.dono.email, negocio.dono.senha);
    await page.goto("/painel/configuracoes");
    const secao = page.getByRole("region", { name: "Banner de fundo" });

    // Escolhida, a imagem aparece antes de salvar: na miniatura e na prévia do celular.
    await secao.locator('input[type="file"]').setInputFiles(BANNER);
    await expect(secao.getByRole("img", { name: "Prévia do novo banner" })).toBeVisible();
    // A prévia do celular fica ao lado da seção (aria-hidden): conta-se na página inteira.
    await expect(page.locator('img[src^="blob:"]')).toHaveCount(2);

    await secao.getByRole("button", { name: "Salvar banner" }).click();
    await expect(secao.getByRole("status")).toContainText("Banner atualizado.");

    await page.goto(`/${negocio.slug}`);
    const fundo = page.locator(SELETOR_BANNER).first();
    await expect(fundo).toBeAttached();
    const src = await fundo.getAttribute("src");
    expect(src).toMatch(/\/arquivos\/negocios\/.+\/banner\/.+\.webp$/);
    const resposta = await page.request.get(src!);
    expect(resposta.status()).toBe(200);
    expect(resposta.headers()["content-type"]).toBe("image/webp");
    await expect.poll(() => fundo.evaluate((imagem: HTMLImageElement) => imagem.complete && imagem.naturalWidth > 0)).toBe(true);

    // O cabeçalho continua visível por cima do banner, e o botão de compartilhar existe.
    await expect(page.getByRole("heading", { name: negocio.nome })).toBeVisible();
    await expect(page.getByRole("button", { name: "Compartilhar" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Remover pede confirmação na própria página; depois a imagem some da página pública.
    await page.goto("/painel/configuracoes");
    await secao.getByRole("button", { name: "Remover banner" }).click();
    await secao.getByRole("button", { name: "Confirmar remoção" }).click();
    await expect(secao.getByRole("status")).toContainText("Banner removido.");

    await page.goto(`/${negocio.slug}`);
    await expect(page.locator(SELETOR_BANNER)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: negocio.nome })).toBeVisible();
  });
});
