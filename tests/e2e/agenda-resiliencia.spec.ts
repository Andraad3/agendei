import { expect } from "@playwright/test";
import { diaDeReserva } from "./helpers/datas";
import { entrarComMagicLink } from "./helpers/sessao";
import { test } from "./fixtures";

// A ressincronização da agenda (busca REST depois da assinatura) falha uma vez com 401, como
// acontecia quando a consulta saía sem o JWT do dono. A agenda não pode ficar presa em
// "reconectando": tem que tentar de novo sozinha e voltar a "ao vivo".
test("agenda volta a ao vivo depois de uma ressincronização que falhou", async ({ browser, negocio }) => {
  const contexto = await browser.newContext();
  try {
    const dono = await contexto.newPage();
    await entrarComMagicLink(dono, negocio.dono.email);

    let falhas = 0;
    let consultas = 0;
    await dono.route("**/rest/v1/bookings**", async (rota) => {
      consultas++;
      if (falhas === 0) {
        falhas++;
        await rota.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ code: "42501", message: "permission denied for table bookings" }),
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
