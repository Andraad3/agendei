import { expect } from "@playwright/test";
import { buscarReservaPorEmail, jobsDaReserva, lerReserva, sufixo } from "./helpers/banco";
import { diaDeReserva } from "./helpers/datas";
import { VIEWPORT_CELULAR, chegarAoFormulario, preencherDadosEConfirmar } from "./helpers/reserva";
import { test } from "./fixtures";

const dia = diaDeReserva(3);

test.describe("cliente: reserva na página pública", () => {
  test.use({ viewport: VIEWPORT_CELULAR });

  test("escolhe serviço, profissional, dia e horário, e vê a confirmação", async ({ page, negocio }) => {
    const email = `cliente-${sufixo()}@example.test`;
    await chegarAoFormulario(page, negocio, { profissional: "Zé", dia });
    await preencherDadosEConfirmar(page, { nome: "Maria Teste", email, telefone: "11988887777" });

    await expect(page).toHaveURL(/\/confirmado/);
    await expect(page.getByText("Reserva confirmada")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Até lá, Maria!" })).toBeVisible();
    // O bilhete da confirmação traz serviço, profissional, duração e data/hora.
    const bilhete = page.getByRole("group", { name: "Resumo da reserva" });
    await expect(bilhete.getByText("Corte", { exact: true })).toBeVisible();
    await expect(bilhete).toContainText("Zé · 30 min");
    await expect(bilhete).toContainText(/às 09:00/);

    // Banco: a reserva existe com os dados certos e a fila tem a confirmação e o lembrete.
    const id = await buscarReservaPorEmail(email);
    expect(id, "reserva criada pelo formulário").not.toBeNull();
    const reserva = await lerReserva(id!);
    expect(reserva).toMatchObject({ status: "confirmed", customer_name: "Maria Teste", customer_email: email });
    expect(reserva.service_id).toBe(negocio.corteId);
    expect(reserva.staff_id).toBe(negocio.zeId);

    const jobs = await jobsDaReserva(id!);
    const tipos = jobs.map((j) => j.type);
    expect(tipos).toEqual(expect.arrayContaining(["send_confirmation", "send_reminder"]));
    for (const job of jobs.filter((j) => ["send_confirmation", "send_reminder"].includes(j.type))) {
      expect(job.done_at, `${job.type} ainda pendente`).toBeNull();
    }
  });

  test('"Qualquer profissional" reserva com alguém que faz o serviço', async ({ page, negocio }) => {
    const email = `cliente-${sufixo()}@example.test`;
    await chegarAoFormulario(page, negocio, { profissional: "Qualquer profissional", dia });
    await preencherDadosEConfirmar(page, { nome: "João Qualquer", email, telefone: "11977776666" });

    await expect(page).toHaveURL(/\/confirmado/);
    await expect(page.getByRole("heading", { name: "Até lá, João!" })).toBeVisible();

    // Quem faz Corte: Zé ou Carlos (Carlos não faz Barba, mas faz Corte).
    const reserva = await lerReserva((await buscarReservaPorEmail(email))!);
    expect([negocio.zeId, negocio.carlosId]).toContain(reserva.staff_id);
    expect(reserva.service_id).toBe(negocio.corteId);
  });
});
