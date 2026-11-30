import { expect } from "@playwright/test";
import { buscarReservaPorEmail, lerReserva, sql, sufixo } from "./helpers/banco";
import { diaDeReserva } from "./helpers/datas";
import { VIEWPORT_CELULAR, chegarAoFormulario, preencherDadosEConfirmar } from "./helpers/reserva";
import { test as testeComNegocio } from "./fixtures";

// Dois clientes abrem o mesmo horário ao mesmo tempo. O primeiro confirma; o segundo, que
// também estava no formulário, toma o conflito no envio.
testeComNegocio("segundo cliente no mesmo horário vê conflito, lista recarregada e dados preservados", async ({
  browser,
  negocio,
}) => {
  const dia = diaDeReserva(3);
  const contextoA = await browser.newContext({ viewport: VIEWPORT_CELULAR });
  const contextoB = await browser.newContext({ viewport: VIEWPORT_CELULAR });
  try {
    const a = await contextoA.newPage();
    const b = await contextoB.newPage();
    const opcoes = { profissional: "Zé" as const, dia };

    // Os dois chegam ao formulário do mesmo horário (09:00 com o Zé) antes de qualquer envio.
    await chegarAoFormulario(a, negocio, opcoes);
    await chegarAoFormulario(b, negocio, opcoes);

    const emailA = `primeira-${sufixo()}@example.test`;
    const emailB = `segunda-${sufixo()}@example.test`;

    // Primeiro confirma.
    await preencherDadosEConfirmar(a, { nome: "Primeira Cliente", email: emailA, telefone: "11911111111" });
    await expect(a).toHaveURL(/\/confirmado/);

    // Segundo envia o mesmo horário: conflito.
    await preencherDadosEConfirmar(b, { nome: "Segunda Cliente", email: emailB, telefone: "11922222222" });
    await expect(b.getByRole("alert").filter({ hasText: "Esse horário acabou de ser ocupado" })).toBeVisible();
    await expect(b.getByRole("heading", { name: "Escolha outro horário" })).toBeVisible();

    // Lista recarregada: os horários livres aparecem, e o 09:00 que foi ocupado sai.
    const horarios = b.getByRole("button", { name: /^\d{2}:\d{2}$/ });
    await expect(horarios.first()).toBeVisible();
    expect(await horarios.count()).toBeGreaterThan(0);
    await expect(b.getByRole("button", { name: "09:00", exact: true })).toHaveCount(0);

    // Escolhe outro horário: volta ao formulário com os dados digitados preservados.
    await horarios.first().click();
    await expect(b.getByLabel("Nome", { exact: true })).toHaveValue("Segunda Cliente");
    await expect(b.getByLabel("E-mail", { exact: true })).toHaveValue(emailB);
    // A máscara formata o telefone enquanto o cliente digita; o valor digitado é preservado.
    await expect(b.getByLabel("Telefone com DDD")).toHaveValue("(11) 92222-2222");

    // Confirma no novo horário.
    await b.getByRole("button", { name: "Confirmar reserva" }).click();
    await expect(b).toHaveURL(/\/confirmado/);

    // Banco: a primeira reserva está às 09:00; a segunda existe em outro horário, sem sobrepor.
    const primeira = await lerReserva((await buscarReservaPorEmail(emailA))!);
    const segunda = await lerReserva((await buscarReservaPorEmail(emailB))!);
    expect(primeira.status).toBe("confirmed");
    expect(segunda.status).toBe("confirmed");
    const [{ n }] = await sql()<{ n: number }[]>`
      select count(*)::int as n from public.bookings
      where staff_id = ${negocio.zeId}::uuid and status = 'confirmed'
        and lower(period) = (select lower(period) from public.bookings where id = ${primeira.id}::uuid)`;
    expect(n).toBe(1);
  } finally {
    await contextoA.close();
    await contextoB.close();
  }
});
