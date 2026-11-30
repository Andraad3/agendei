import path from "node:path";
import { expect, test as base } from "@playwright/test";
import { apagarNegocio, criarNegocio, type Negocio } from "./helpers/banco";
import { entrarComSenha } from "./helpers/sessao";

// Fotos dos serviços (E3): o dono envia, reordena e escreve o texto alternativo; a página pública
// mostra a miniatura no botão do serviço, a galeria no passo seguinte (com status 200), a tela
// cheia (teclado, Esc e foco de volta), e a remoção some da página. Armazenamento local, como o
// resto da suíte (STORAGE_DRIVER=local em playwright.config.ts).

const FOTO_CORTE = path.join(__dirname, "fixtures", "servico-corte.jpg");
const FOTO_BARBA = path.join(__dirname, "fixtures", "servico-barba.png");
const ALT_CORTE = "Corte com degradê";
const ALT_BARBA = "Barba feita na navalha";
const SELETOR_FOTO_SERVICO = 'img[src*="/arquivos/negocios/"][src*="/servicos/"]';

const test = base.extend<{ negocio: Negocio }>({
  negocio: async ({}, aplicar) => {
    const negocio = await criarNegocio({ rotulo: "dono-fotos-servico" });
    try {
      await aplicar(negocio);
    } finally {
      await apagarNegocio(negocio);
    }
  },
});

test.describe("fotos dos serviços", () => {
  test("dono publica, reordena e remove fotos; a página pública mostra miniatura, galeria e tela cheia", async ({ page, negocio }) => {
    await entrarComSenha(page, negocio.dono.email, negocio.dono.senha);
    await page.goto("/painel/servicos");

    // Painel: abre o serviço Corte e envia duas fotos de uma vez (uma por requisição, em sequência).
    const editarCorte = page.getByRole("button", { name: "Editar Corte", exact: true });
    await editarCorte.click();
    const editor = page.getByRole("dialog", { name: "Editar Corte" });
    await editor.getByRole("tab", { name: "Fotos" }).click();
    const fotos = editor.getByRole("region", { name: "Fotos", exact: true });
    await expect(fotos.getByText("0 de 6")).toBeVisible();
    await fotos.locator('input[type="file"]').setInputFiles([FOTO_CORTE, FOTO_BARBA]);
    await expect(fotos.getByText("2 de 6")).toBeVisible();

    const itens = fotos.getByRole("list", { name: "Fotos do serviço" }).locator("> li");
    await expect(itens).toHaveCount(2);

    // Texto alternativo em cada foto.
    await itens.nth(0).getByLabel("Texto alternativo").fill(ALT_CORTE);
    await itens.nth(0).getByRole("button", { name: "Salvar texto" }).click();
    await expect(editor.getByText("Texto alternativo salvo.").last()).toBeVisible();
    await itens.nth(1).getByLabel("Texto alternativo").fill(ALT_BARBA);
    await itens.nth(1).getByRole("button", { name: "Salvar texto" }).click();
    await expect(itens.nth(1).getByRole("img", { name: ALT_BARBA })).toBeVisible();

    // Reordena: a barba passa para a primeira posição.
    await itens.nth(1).getByRole("button", { name: "Mover para a esquerda" }).click();
    await expect(editor.getByText("Ordem atualizada.")).toBeVisible();
    await expect(itens.nth(0).getByLabel("Texto alternativo")).toHaveValue(ALT_BARBA);
    await expect(itens.nth(1).getByLabel("Texto alternativo")).toHaveValue(ALT_CORTE);

    // Fechar pelo X do cabeçalho do diálogo (a única ação de fechar no rodapé foi removida).
    await editor.getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(editarCorte).toBeFocused();

    // Página pública: a miniatura aparece no botão do serviço (o nome do link não muda).
    await page.goto(`/${negocio.slug}`);
    const linkCorte = page.getByRole("link", { name: /^Corte/ });
    await expect(linkCorte.locator(SELETOR_FOTO_SERVICO)).toHaveCount(1);

    // Passo seguinte: a galeria tem as 2 fotos, e cada uma responde 200.
    await linkCorte.click();
    const galeria = page.getByRole("region", { name: "Fotos de Corte" });
    await expect(galeria.locator("img")).toHaveCount(2);
    const srcs = await galeria.locator("img").evaluateAll((imgs) => imgs.map((img) => img.getAttribute("src")));
    for (const src of srcs) {
      const resposta = await page.request.get(src!);
      expect(resposta.status()).toBe(200);
      expect(resposta.headers()["content-type"]).toBe("image/webp");
    }
    const srcBarba = srcs[0]!;

    // Tela cheia: abre na foto 1, a seta do teclado avança para "2 / 2", Esc fecha e o foco volta.
    await galeria.getByRole("button", { name: "Ampliar foto 1 de 2" }).click();
    const dialogo = page.getByRole("dialog", { name: "Fotos de Corte" });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByText("1 / 2")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(dialogo.getByText("2 / 2")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialogo).toBeHidden();
    await expect(galeria.getByRole("button", { name: "Ampliar foto 1 de 2" })).toBeFocused();

    // Remove a primeira foto (a barba) no painel: ela some da página pública.
    await page.goto("/painel/servicos");
    await editarCorte.click();
    await editor.getByRole("tab", { name: "Fotos" }).click();
    const fotosPainel = editor.getByRole("region", { name: "Fotos", exact: true });
    const primeira = fotosPainel.getByRole("list", { name: "Fotos do serviço" }).locator("> li").nth(0);
    await primeira.getByRole("button", { name: "Remover foto" }).click();
    await page.getByRole("dialog", { name: "Remover esta foto?" }).getByRole("button", { name: "Sim, remover" }).click();
    await expect(editor.getByText("Foto removida.")).toBeVisible();
    await expect(fotosPainel.getByText("1 de 6")).toBeVisible();

    await page.goto(`/${negocio.slug}`);
    await page.getByRole("link", { name: /^Corte/ }).click();
    const galeriaDepois = page.getByRole("region", { name: "Fotos de Corte" });
    await expect(galeriaDepois.locator("img")).toHaveCount(1);
    await expect(galeriaDepois.locator("img")).toHaveAttribute("alt", ALT_CORTE);
    await expect(galeriaDepois.locator(`img[src="${srcBarba}"]`)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
