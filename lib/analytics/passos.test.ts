import { describe, expect, it } from "vitest";
import { passoDaReserva } from "./passos";

const CAMINHO = "/barbearia-do-ze";

describe("passoDaReserva", () => {
  it("página inicial (sem serviço): sem passo", () => {
    expect(passoDaReserva(CAMINHO, {})).toBeNull();
  });

  it("serviço escolhido, sem profissional: passo profissional", () => {
    expect(passoDaReserva(CAMINHO, { servico: "a" })).toBe("profissional");
  });

  it("com profissional, sem dia: passo dia", () => {
    expect(passoDaReserva(CAMINHO, { servico: "a", profissional: "any" })).toBe("dia");
  });

  it("com dia, sem horário: passo horario", () => {
    expect(passoDaReserva(CAMINHO, { servico: "a", profissional: "any", dia: "2026-11-20" })).toBe("horario");
  });

  it("com horário escolhido: passo dados", () => {
    expect(
      passoDaReserva(CAMINHO, { servico: "a", profissional: "any", dia: "2026-11-20", inicio: "2026-11-20T12:00:00Z" }),
    ).toBe("dados");
  });

  it("página de confirmação é o passo confirmado", () => {
    expect(passoDaReserva("/barbearia-do-ze/confirmado", {})).toBe("confirmado");
  });
});
