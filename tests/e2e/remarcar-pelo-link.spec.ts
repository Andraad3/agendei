import { expect } from "@playwright/test";
import { obterSegredoDoToken, signBookingToken } from "@/lib/booking-token";
import { criarReserva, lerReserva, sql, sufixo } from "./helpers/banco";
import { diaDeReserva, nomeDoLinkDoDia } from "./helpers/datas";
import { test } from "./fixtures";
import { VIEWPORT_CELULAR } from "./helpers/reserva";

test.use({ viewport: VIEWPORT_CELULAR });

test("cliente remarca pelo link: escolhe dia e horário, confirma e a agenda muda", async ({ page, negocio }) => {
  const dia = diaDeReserva(3);
  const inicio = `${dia}T09:00:00-03:00`;
  const email = `cliente-${sufixo()}@example.test`;
  const bookingId = await criarReserva(negocio, inicio, { nome: "Maria Remarca", email });
  const token = signBookingToken({ bookingId, expiresAt: new Date(inicio) }, obterSegredoDoToken());

  await page.goto(`/reserva/${token}`);
  await expect(page.getByRole("heading", { name: "Olá, Maria!" })).toBeVisible();
  await page.getByRole("link", { name: "Remarcar" }).click();

  // Passo 1: profissional. O atual (Zé) já vem na lista.
  await expect(page.getByRole("heading", { name: /Quem faz corte/ })).toBeVisible();
  await page.getByRole("link", { name: "Zé", exact: true }).click();

  // Passo 2: dia. O dia atual aparece, mesmo com o horário ocupado por esta própria reserva.
  await page.getByRole("link", { name: nomeDoLinkDoDia(dia) }).click();

  // Passo 3: horário. Escolhe 10:00 (o 09:00 é o da própria reserva).
  await expect(page.getByRole("heading", { name: "Escolha o horário" })).toBeVisible();
  await page.getByRole("link", { name: "10:00", exact: true }).click();

  // Passo 4: confirmação do novo horário, com o horário atual à vista.
  await expect(page.getByRole("heading", { name: "Confirmar nova data" })).toBeVisible();
  await expect(page.getByText("Horário atual")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Confirmar nova data" }).click();

  await expect(page).toHaveURL(/aviso=remarcada/);
  await expect(page.getByRole("status").filter({ hasText: "Reserva remarcada" })).toBeVisible();

  // Banco: a mesma reserva, agora às 10:00 (SP), e continua confirmada.
  const reserva = await lerReserva(bookingId);
  expect(reserva.status).toBe("confirmed");
  const [{ inicio: novo }] = await sql()<{ inicio: string }[]>`
    select to_char(lower(period) at time zone 'America/Sao_Paulo', 'HH24:MI') as inicio
    from public.bookings where id = ${bookingId}::uuid`;
  expect(novo).toBe("10:00");
});

test("remarcar: se o horário for ocupado antes da confirmação, volta à lista com o aviso", async ({ page, negocio }) => {
  const dia = diaDeReserva(3);
  const bookingId = await criarReserva(negocio, `${dia}T09:00:00-03:00`, {
    nome: "Maria Conflito",
    email: `cliente-${sufixo()}@example.test`,
  });
  const token = signBookingToken({ bookingId, expiresAt: new Date(`${dia}T09:00:00-03:00`) }, obterSegredoDoToken());

  // A tela de confirmação do 10:00 abre com o horário livre...
  const inicio = new Date(`${dia}T10:00:00-03:00`).toISOString();
  await page.goto(`/reserva/${token}/remarcar?profissional=${negocio.zeId}&dia=${dia}&inicio=${encodeURIComponent(inicio)}`);
  await expect(page.getByRole("heading", { name: "Confirmar nova data" })).toBeVisible();

  // ...e outro cliente ocupa esse horário antes de o primeiro confirmar.
  await criarReserva(negocio, `${dia}T10:00:00-03:00`, { nome: "Outro Cliente", email: `outro-${sufixo()}@example.test` });
  await page.getByRole("button", { name: "Confirmar nova data" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "Esse horário acabou de ser ocupado" })).toBeVisible();
  await expect(page.getByRole("link", { name: "10:00", exact: true })).toHaveCount(0);
  // A reserva original continua no 09:00.
  expect((await lerReserva(bookingId)).status).toBe("confirmed");
});
