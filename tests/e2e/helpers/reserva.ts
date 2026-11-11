import { expect, type Page } from "@playwright/test";
import type { Negocio } from "./banco";
import { nomeDoLinkDoDia } from "./datas";

/** Página pública no celular (375×812), como o cliente abre o link no Instagram. */
export const VIEWPORT_CELULAR = { width: 375, height: 812 };

/**
 * Percorre o fluxo público até o formulário de dados: serviço → profissional → dia → horário.
 * Só usa papel, rótulo e texto acessível.
 */
export async function chegarAoFormulario(
  page: Page,
  negocio: Pick<Negocio, "slug">,
  opcoes: { profissional: "Zé" | "Qualquer profissional"; dia: string; horario?: string },
) {
  await page.goto(`/${negocio.slug}`);
  await expect(page.getByRole("heading", { name: "Agende um horário" })).toBeVisible();
  await page.getByRole("link", { name: /Corte\s*30\s+min\s+·\s+R\$/ }).first().click();

  await expect(page.getByRole("heading", { name: /Quem faz corte/ })).toBeVisible();
  const profissional =
    opcoes.profissional === "Zé"
      ? page.getByRole("link", { name: "Zé", exact: true })
      : page.getByRole("link", { name: /Qualquer profissional/ });
  await profissional.click();

  await page.getByRole("link", { name: nomeDoLinkDoDia(opcoes.dia) }).click();
  await page.getByRole("link", { name: opcoes.horario ?? "09:00", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Seus dados" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

export type DadosCliente = { nome: string; email: string; telefone: string };

export async function preencherDadosEConfirmar(page: Page, dados: DadosCliente) {
  await page.getByLabel("Nome", { exact: true }).fill(dados.nome);
  await page.getByLabel("E-mail", { exact: true }).fill(dados.email);
  await page.getByLabel("Telefone com DDD").fill(dados.telefone);
  await page.getByRole("button", { name: "Confirmar reserva" }).click();
}
