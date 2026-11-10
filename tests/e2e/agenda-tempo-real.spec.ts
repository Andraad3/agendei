import { expect } from "@playwright/test";
import { buscarReservaPorEmail, sql, sufixo } from "./helpers/banco";
import { diaDeReserva } from "./helpers/datas";
import { chegarAoFormulario, preencherDadosEConfirmar, VIEWPORT_CELULAR } from "./helpers/reserva";
import { entrarComMagicLink } from "./helpers/sessao";
import { test } from "./fixtures";

type ComMarca = Window & { __semRecarga?: boolean };

// BUG DO APP (ver relatório da T8): o socket do Realtime no navegador nunca recebe o access_token
// do dono (nenhuma mensagem `access_token` no WebSocket; o `phx_join` sai sem ele), então o canal
// roda como `anon`. Com `anon` o INSERT não é entregue, e a assinatura de DELETE com filtro
// `business_id` é rejeitada ("invalid column for filter business_id"). A página mostra "ao vivo"
// mesmo assim. O teste está marcado com `fixme` até o hook de `components/agenda` autenticar o canal.
test.fixme("reserva nova aparece na agenda aberta sem recarregar, e some ao cancelar", async ({ browser, negocio }) => {
  const dia = diaDeReserva(3);
  const contextoDono = await browser.newContext();
  const contextoCliente = await browser.newContext({ viewport: VIEWPORT_CELULAR });
  try {
    // Dono logado, com a agenda do dia da reserva aberta.
    const dono = await contextoDono.newPage();
    await entrarComMagicLink(dono, negocio.dono.email);
    await dono.goto(`/painel/agenda?view=dia&date=${dia}`);
    await expect(dono.getByText("ao vivo")).toBeVisible({ timeout: 20_000 });

    // Marca na janela: se a página recarregar, a marca some. Prova que a atualização é do Realtime.
    await dono.evaluate(() => {
      (window as ComMarca).__semRecarga = true;
    });

    // Cliente reserva pela página pública, em outro contexto.
    const cliente = await contextoCliente.newPage();
    const email = `tempo-real-${sufixo()}@example.test`;
    await chegarAoFormulario(cliente, negocio, { profissional: "Zé", dia });
    await preencherDadosEConfirmar(cliente, { nome: "Cliente Tempo Real", email, telefone: "11933334444" });
    await expect(cliente).toHaveURL(/\/confirmado/);

    // A reserva aparece na agenda do dono sem recarregar.
    await expect(dono.getByText("Cliente Tempo Real")).toBeVisible({ timeout: 15_000 });
    expect(await dono.evaluate(() => (window as ComMarca).__semRecarga)).toBe(true);

    // Cancelamento pelo SQL (o status vira "cancelled") e a reserva some da agenda.
    const id = (await buscarReservaPorEmail(email))!;
    await sql()`update public.bookings set status = 'cancelled' where id = ${id}::uuid`;
    await expect(dono.getByText("Cliente Tempo Real")).toHaveCount(0, { timeout: 15_000 });
    expect(await dono.evaluate(() => (window as ComMarca).__semRecarga)).toBe(true);
  } finally {
    await contextoDono.close();
    await contextoCliente.close();
  }
});
