import { expect } from "@playwright/test";
import { diaDeReserva } from "./helpers/datas";
import { entrarComSenha } from "./helpers/sessao";
import { test } from "./fixtures";

// A ressincronização da agenda (busca da lista depois do stream ficar pronto) falha uma vez com 500,
// como um erro momentâneo do servidor. A agenda não pode ficar presa em "reconectando": tem que
// tentar de novo sozinha, com backoff, e voltar a "ao vivo". (Um 401 aqui manda para o login, então
// não é o caso testado.)
test("agenda volta a ao vivo depois de uma ressincronização que falhou", async ({ browser, negocio }) => {
  const contexto = await browser.newContext();
  try {
    const dono = await contexto.newPage();
    await entrarComSenha(dono, negocio.dono.email, negocio.dono.senha);

    let falhas = 0;
    let consultas = 0;
    await dono.route("**/api/painel/agenda/bookings**", async (rota) => {
      consultas++;
      if (falhas === 0) {
        falhas++;
        await rota.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "falha simulada" }),
        });
        return;
      }
      await rota.continue();
    });

    await dono.goto(`/painel/agenda?view=dia&date=${diaDeReserva(3)}`);
    await expect(dono.getByText("ao vivo")).toBeVisible({ timeout: 20_000 });
    expect(falhas, "a primeira consulta foi de fato recusada").toBe(1);
    // A nova tentativa acontece com backoff (meio segundo a um segundo), então espera o contador.
    await expect.poll(() => consultas, { message: "houve nova tentativa depois da falha" }).toBeGreaterThanOrEqual(2);
  } finally {
    await contexto.close();
  }
});
