import { describe, expect, it } from "vitest";
import { situacaoDaReserva } from "./booking-manage";

const INICIO = new Date("2026-12-10T15:00:00.000Z");
const MIN = 60_000;

function situacao(agoraMs: number, extra: Partial<Parameters<typeof situacaoDaReserva>[0]> = {}) {
  return situacaoDaReserva({
    status: "confirmed",
    inicio: INICIO,
    agora: new Date(agoraMs),
    antecedenciaMinutos: 120,
    ...extra,
  });
}

describe("situacaoDaReserva", () => {
  it("permite alterar bem antes do prazo", () => {
    expect(situacao(INICIO.getTime() - 3 * 60 * MIN)).toEqual({ podeAlterar: true });
  });

  it("exatamente no limite do prazo ainda permite (a RPC recusa só depois)", () => {
    expect(situacao(INICIO.getTime() - 120 * MIN)).toEqual({ podeAlterar: true });
  });

  it("um minuto depois do limite já está no prazo mínimo", () => {
    expect(situacao(INICIO.getTime() - 120 * MIN + 1)).toEqual({ podeAlterar: false, motivo: "prazo" });
  });

  it("depois do início o atendimento já passou", () => {
    expect(situacao(INICIO.getTime())).toEqual({ podeAlterar: false, motivo: "ja_passou" });
    expect(situacao(INICIO.getTime() + MIN)).toEqual({ podeAlterar: false, motivo: "ja_passou" });
  });

  it("reserva cancelada não pode mais ser alterada", () => {
    expect(situacao(INICIO.getTime() - 5 * 60 * MIN, { status: "cancelled" })).toEqual({
      podeAlterar: false,
      motivo: "cancelada",
    });
  });

  it("reserva concluída ou sem comparecimento está encerrada", () => {
    for (const status of ["completed", "no_show"]) {
      expect(situacao(INICIO.getTime() - 5 * 60 * MIN, { status })).toEqual({
        podeAlterar: false,
        motivo: "encerrada",
      });
    }
  });

  it("respeita a antecedência configurada do negócio", () => {
    const agora = INICIO.getTime() - 60 * MIN;
    expect(situacao(agora, { antecedenciaMinutos: 120 })).toEqual({ podeAlterar: false, motivo: "prazo" });
    expect(situacao(agora, { antecedenciaMinutos: 30 })).toEqual({ podeAlterar: true });
    expect(situacao(agora, { antecedenciaMinutos: 0 })).toEqual({ podeAlterar: true });
  });
});
