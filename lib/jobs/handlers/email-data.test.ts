import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyBookingToken } from "@/lib/booking-token";
import { toEmailData } from "./email-data";
import type { BookingForEmail } from "./load-booking";

const SEGREDO = "segredo-de-teste";

function reserva(overrides: Partial<BookingForEmail> = {}): BookingForEmail {
  return {
    id: randomUUID(),
    status: "confirmed",
    customer_name: "Maria",
    customer_email: "maria@example.test",
    starts_at: new Date("2026-12-10T15:00:00.000Z"),
    service_name: "Corte",
    staff_name: "Zé",
    business_name: "Barbearia",
    business_slug: "barbearia",
    timezone: "America/Sao_Paulo",
    ...overrides,
  };
}

describe("toEmailData", () => {
  it("monta o link de cancelar e remarcar com um token válido para a reserva", () => {
    const r = reserva();
    const dados = toEmailData(r, "https://agendei.app/", SEGREDO);

    const prefixo = "https://agendei.app/reserva/";
    expect(dados.manageUrl?.startsWith(prefixo)).toBe(true);
    const token = dados.manageUrl!.slice(prefixo.length);

    expect(verifyBookingToken(token, SEGREDO, new Date("2026-12-01T00:00:00Z"))).toEqual({
      ok: true,
      bookingId: r.id,
    });
  });

  it("o token expira no início do atendimento", () => {
    const r = reserva();
    const token = toEmailData(r, "https://agendei.app", SEGREDO).manageUrl!.split("/reserva/")[1];
    expect(verifyBookingToken(token, SEGREDO, r.starts_at)).toEqual({ ok: false, reason: "expired" });
  });

  it("mantém a página pública do negócio junto do link", () => {
    const dados = toEmailData(reserva(), "https://agendei.app/", SEGREDO);
    expect(dados.pageUrl).toBe("https://agendei.app/barbearia");
  });
});
