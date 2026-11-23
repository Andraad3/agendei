import { expect, test } from "@playwright/test";

test("o espaço entre palavras acompanha o texto de corpo e não afeta os títulos display", async ({ page }) => {
  await page.goto("/login");
  const espaco = (seletor: string) =>
    page.locator(seletor).first().evaluate((el) => {
      const estilo = getComputedStyle(el);
      return { palavra: Number.parseFloat(estilo.wordSpacing) || 0, fonte: Number.parseFloat(estilo.fontSize) };
    });

  const corpo = await espaco("h1");
  expect(corpo.palavra / corpo.fonte).toBeCloseTo(0.07, 3);

  const botao = await espaco("button");
  expect(botao.palavra / botao.fonte).toBeCloseTo(0.07, 3);

  const display = await espaco(".font-display");
  expect(display.palavra).toBe(0);
});
