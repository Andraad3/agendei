import { expect } from "@playwright/test";
import { obterSegredoDoToken, signBookingToken } from "@/lib/booking-token";
import { criarReserva, jobsDaReserva, lerReserva, sufixo } from "./helpers/banco";
import { diaDeReserva } from "./helpers/datas";
import { test } from "./fixtures";
import { VIEWPORT_CELULAR } from "./helpers/reserva";

test.use({ viewport: VIEWPORT_CELULAR });

test("enquanto o cancelamento está pendente, Esc não fecha o diálogo", async ({ page, negocio }) => {
  const dia = diaDeReserva(3);
  const inicio = `${dia}T09:00:00-03:00`;
  const bookingId = await criarReserva(negocio, inicio, { nome: "Maria Pendente", email: `cliente-${sufixo()}@example.test` });
  const token = signBookingToken({ bookingId, expiresAt: new Date(inicio) }, obterSegredoDoToken());

  // Atrasa a action de cancelar para o diálogo ficar pendente tempo suficiente.
  await page.route((url) => url.pathname.startsWith("/reserva/"), async (route) => {
    if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });

  await page.goto(`/reserva/${token}`);
  await page.getByRole("button", { name: "Cancelar reserva" }).click();
  await page.getByRole("button", { name: "Sim, cancelar reserva" }).click();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Cancelar esta reserva?" })).toBeVisible();
  await expect(page).toHaveURL(/aviso=cancelada/, { timeout: 15_000 });
  expect((await lerReserva(bookingId)).status).toBe("cancelled");
});

test("cliente cancela pelo link do e-mail em dois passos", async ({ page, negocio }) => {
  // Reserva criada por SQL para o Zé, daqui a 3 dias às 09:00 (SP, sem horário de verão).
  const dia = diaDeReserva(3);
  const inicio = `${dia}T09:00:00-03:00`;
  const email = `cliente-${sufixo()}@example.test`;
  const bookingId = await criarReserva(negocio, inicio, { nome: "Maria Cancela", email });

  // Token com o mesmo segredo que o app usa (fallback de dev ou BOOKING_TOKEN_SECRET).
  const token = signBookingToken(
    { bookingId, expiresAt: new Date(inicio) },
    obterSegredoDoToken(),
  );

  // Antes: a reserva está confirmada e tem o lembrete pendente.
  expect((await lerReserva(bookingId)).status).toBe("confirmed");
  expect((await jobsDaReserva(bookingId)).map((j) => j.type)).toContain("send_reminder");

  await page.goto(`/reserva/${token}`);
  await expect(page.getByRole("heading", { name: "Olá, Maria!" })).toBeVisible();

  // Primeiro passo: pergunta. "Não" mantém a reserva.
  await page.getByRole("button", { name: "Cancelar reserva" }).click();
  await expect(page.getByRole("heading", { name: "Cancelar esta reserva?" })).toBeVisible();
  await page.getByRole("button", { name: "Não, manter a reserva" }).click();
  await expect(page.getByRole("button", { name: "Cancelar reserva" })).toBeVisible();
  expect((await lerReserva(bookingId)).status).toBe("confirmed");

  // Segundo passo: confirma o cancelamento.
  await page.getByRole("button", { name: "Cancelar reserva" }).click();
  await page.getByRole("button", { name: "Sim, cancelar reserva" }).click();

  await expect(page).toHaveURL(/aviso=cancelada/);
  expect((await lerReserva(bookingId)).status).toBe("cancelled");
  // O lembrete pendente foi apagado; a confirmação (já enviada ou não) fica no histórico.
  const tipos = (await jobsDaReserva(bookingId)).map((j) => j.type);
  expect(tipos).not.toContain("send_reminder");
});
