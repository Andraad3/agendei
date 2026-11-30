import { describe, expect, it } from "vitest";
import { apareceNaAgenda, formatarMinutos, resumoDaAgenda, type AgendaBooking } from "./agenda";

function reserva(parcial: Partial<AgendaBooking>): AgendaBooking {
  return {
    id: crypto.randomUUID(),
    start: "2026-11-12T13:00:00.000Z",
    end: "2026-11-12T13:30:00.000Z",
    customerName: "Ana",
    customerPhone: "11999990000",
    serviceName: "Corte",
    staffName: "Zé",
    staffId: "z",
    status: "confirmed",
    ...parcial,
  };
}

describe("resumoDaAgenda", () => {
  const agora = new Date("2026-11-12T12:00:00.000Z");

  it("período vazio", () => {
    expect(resumoDaAgenda([], agora)).toEqual({ total: 0, minutosAgendados: 0, profissionais: 0, proxima: null });
  });

  it("soma minutos, conta profissionais distintos e ignora canceladas", () => {
    const r = resumoDaAgenda(
      [
        reserva({ staffId: "z" }),
        reserva({ staffId: "c", start: "2026-11-12T14:00:00.000Z", end: "2026-11-12T14:50:00.000Z" }),
        reserva({ staffId: "z", start: "2026-11-12T15:00:00.000Z", end: "2026-11-12T15:20:00.000Z" }),
        reserva({ staffId: "x", status: "cancelled" }),
      ],
      agora,
    );
    expect(r.total).toBe(3);
    expect(r.minutosAgendados).toBe(100);
    expect(r.profissionais).toBe(2);
  });

  it("próximo atendimento é o primeiro confirmado depois de agora", () => {
    const passada = reserva({ customerName: "Passada", start: "2026-11-12T11:00:00.000Z", end: "2026-11-12T11:30:00.000Z" });
    const depois = reserva({ customerName: "Depois", start: "2026-11-12T16:00:00.000Z", end: "2026-11-12T16:30:00.000Z" });
    const logo = reserva({ customerName: "Logo", start: "2026-11-12T12:30:00.000Z", end: "2026-11-12T13:00:00.000Z" });
    const cancelada = reserva({ customerName: "Cancelada", status: "cancelled", start: "2026-11-12T12:10:00.000Z" });
    expect(resumoDaAgenda([depois, passada, cancelada, logo], agora).proxima?.customerName).toBe("Logo");
  });
});

describe("apareceNaAgenda", () => {
  it("confirmada, concluída e falta aparecem; cancelada não", () => {
    expect(apareceNaAgenda("confirmed")).toBe(true);
    expect(apareceNaAgenda("completed")).toBe(true);
    expect(apareceNaAgenda("no_show")).toBe(true);
    expect(apareceNaAgenda("cancelled")).toBe(false);
    expect(apareceNaAgenda("qualquer-coisa")).toBe(false);
  });
});

describe("resumoDaAgenda com concluídas e faltas", () => {
  const agora = new Date("2026-11-12T12:00:00.000Z");

  it("tempo e equipe incluem concluídas e faltas; próximo só as confirmadas", () => {
    const r = resumoDaAgenda(
      [
        reserva({ staffId: "a", status: "completed", start: "2026-11-12T10:00:00.000Z", end: "2026-11-12T10:30:00.000Z" }),
        reserva({ staffId: "b", status: "no_show", start: "2026-11-12T11:00:00.000Z", end: "2026-11-12T11:20:00.000Z" }),
        reserva({ status: "confirmed", start: "2026-11-12T15:00:00.000Z", end: "2026-11-12T15:40:00.000Z" }),
        reserva({ status: "cancelled", start: "2026-11-12T16:00:00.000Z", end: "2026-11-12T16:40:00.000Z" }),
      ],
      agora,
    );
    expect(r.total).toBe(3);
    expect(r.minutosAgendados).toBe(90);
    expect(r.profissionais).toBe(3);
    expect(r.proxima).not.toBeNull();
    expect(r.proxima?.status).toBe("confirmed");
  });

  it("mantém minutos e profissionais em um período inteiramente passado", () => {
    expect(resumoDaAgenda([
      reserva({ status: "completed" }),
      reserva({ status: "no_show", staffId: "c" }),
      reserva({ status: "cancelled", staffId: "x" }),
    ], new Date("2026-11-13T00:00:00Z"))).toEqual({
      total: 2, minutosAgendados: 60, profissionais: 2, proxima: null,
    });
  });
});

describe("formatarMinutos", () => {
  it.each([
    [0, "0 min"],
    [45, "45 min"],
    [60, "1h"],
    [90, "1h30"],
    [125, "2h05"],
  ])("%i → %s", (min, texto) => {
    expect(formatarMinutos(min)).toBe(texto);
  });
});
