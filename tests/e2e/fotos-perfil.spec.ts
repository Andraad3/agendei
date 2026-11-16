import path from "node:path";
import { expect, test as base } from "@playwright/test";
import { apagarNegocio, criarNegocio, sql, type Negocio } from "./helpers/banco";
import { entrarComSenha } from "./helpers/sessao";

// Fotos de perfil (E2): envio pelo dono e pelo profissional, exibição na página pública, erro para
// arquivo que não é imagem, e remoção que volta às iniciais. Armazenamento local (STORAGE_DRIVER=local,
// ver playwright.config.ts): a imagem sai da rota /arquivos/... com status 200.

const FOTO = path.join(__dirname, "fixtures", "foto-perfil.jpg");
const NAO_E_IMAGEM = path.join(__dirname, "fixtures", "nao-e-imagem.jpg");
const MENSAGEM_FORMATO = "Envie uma imagem JPG, PNG ou WebP de até 5 MB.";
/** Imagens de foto de perfil servidas pelo app (negócio ou profissional). */
const SELETOR_FOTO = 'img[src*="/arquivos/negocios/"]';

const test = base.extend<{ negocio: Negocio }>({
  negocio: async ({}, aplicar) => {
    const negocio = await criarNegocio({ rotulo: "dono-fotos" });
    try {
      await aplicar(negocio);
    } finally {
      await apagarNegocio(negocio);
    }
  },
});

test.describe("fotos de perfil", () => {
  test("dono envia a foto do negócio, a página pública mostra, e remover volta às iniciais", async ({ page, negocio }) => {
    await entrarComSenha(page, negocio.dono.email, negocio.dono.senha);
    await page.goto("/painel/configuracoes");
    const secao = page.getByRole("region", { name: "Foto ou logo do negócio" });

    // Arquivo que não é imagem (extensão .jpg, conteúdo de texto): o servidor recusa.
    await secao.locator('input[type="file"]').setInputFiles(NAO_E_IMAGEM);
    await secao.getByRole("button", { name: "Salvar foto" }).click();
    await expect(secao.getByRole("alert")).toContainText(MENSAGEM_FORMATO);

    // Foto de verdade: envia, e a prévia vira a foto salva.
    await secao.locator('input[type="file"]').setInputFiles(FOTO);
    await expect(secao.getByRole("img", { name: /Prévia da nova foto/ })).toBeVisible();
    await secao.getByRole("button", { name: "Salvar foto" }).click();
    await expect(secao.getByRole("status")).toContainText("Foto atualizada.");

    await page.goto(`/${negocio.slug}`);
    const foto = page.locator(SELETOR_FOTO).first();
    await expect(foto).toBeVisible();
    const src = await foto.getAttribute("src");
    // O caminho é /arquivos/...; o navegador pode mostrar a origem completa, por isso não é ancorado no início.
    expect(src).toMatch(/\/arquivos\/negocios\/.+\/perfil\/.+\.webp$/);
    const resposta = await page.request.get(src!);
    expect(resposta.status()).toBe(200);
    expect(resposta.headers()["content-type"]).toBe("image/webp");

    // Remover: a página pública volta às iniciais (nenhuma imagem de foto no cabeçalho).
    await page.goto("/painel/configuracoes");
    await secao.getByRole("button", { name: "Remover foto" }).click();
    await expect(secao.getByRole("status")).toContainText("Foto removida.");
    await page.goto(`/${negocio.slug}`);
    await expect(page.locator(SELETOR_FOTO)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("profissional demo envia a própria foto e ela aparece no passo profissional; remover volta às iniciais", async ({ page }) => {
    // O negócio de demonstração não tem serviço: o teste cria um só para o profissional demo e
    // apaga no fim. Assim o passo "profissional" da página pública aparece.
    const [demo] = await sql()<{ staff_id: string; service_id: string; slug: string }[]>`
      with alvo as (
        select s.id as staff_id, s.business_id, b.slug
        from public.staff s
        join public.businesses b on b.id = s.business_id
        join public.users u on u.id = s.user_id
        where u.email = ${(process.env.DEMO_STAFF_EMAIL ?? "").toLowerCase()}
      ), servico as (
        insert into public.services (business_id, name, duration_minutes, price_cents)
        select business_id, 'Corte para fotos (E2E)', 30, 4000 from alvo
        returning id
      ), vinculo as (
        insert into public.staff_services (staff_id, service_id)
        select alvo.staff_id, servico.id from alvo cross join servico
      )
      select alvo.staff_id, servico.id as service_id, alvo.slug from alvo cross join servico`;
    expect(demo).toBeDefined();

    try {
      await page.goto("/login");
      await page.getByRole("button", { name: "Entrar como profissional (demo)" }).click();
      await page.waitForURL(/\/profissional\/agenda/);

      await page.goto("/profissional/perfil");
      const secao = page.getByRole("region", { name: "Sua foto" });
      await secao.locator('input[type="file"]').setInputFiles(FOTO);
      await secao.getByRole("button", { name: "Salvar foto" }).click();
      await expect(secao.getByRole("status")).toContainText("Foto atualizada.");

      await page.goto(`/${demo.slug}?servico=${demo.service_id}`);
      await expect(page.getByRole("heading", { name: /Quem faz/ })).toBeVisible();
      const foto = page.locator(SELETOR_FOTO).first();
      await expect(foto).toBeVisible();
      const resposta = await page.request.get((await foto.getAttribute("src"))!);
      expect(resposta.status()).toBe(200);

      await page.goto("/profissional/perfil");
      await secao.getByRole("button", { name: "Remover foto" }).click();
      await expect(secao.getByRole("status")).toContainText("Foto removida.");
      await page.goto(`/${demo.slug}?servico=${demo.service_id}`);
      await expect(page.getByRole("heading", { name: /Quem faz/ })).toBeVisible();
      await expect(page.locator(SELETOR_FOTO)).toHaveCount(0);
    } finally {
      await sql()`delete from public.staff_services where service_id = ${demo.service_id}::uuid`;
      await sql()`delete from public.services where id = ${demo.service_id}::uuid`;
    }
  });
});
