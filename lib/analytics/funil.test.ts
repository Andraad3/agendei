import { describe, expect, it } from "vitest";
import { etapasDoFunil, larguraDaBarra } from "./funil";

describe("etapasDoFunil", () => {
  it("cada etapa é uma fração da primeira (visitantes)", () => {
    const etapas = etapasDoFunil({ visitantes: 200, escolheramServico: 100, escolheramHorario: 50, reservaram: 10 });
    expect(etapas.map((e) => e.valor)).toEqual([200, 100, 50, 10]);
    expect(etapas.map((e) => e.fracao)).toEqual([1, 0.5, 0.25, 0.05]);
  });

  it("sem visitantes, nenhuma etapa tem percentual (sem divisão por zero)", () => {
    const etapas = etapasDoFunil({ visitantes: 0, escolheramServico: 0, escolheramHorario: 0, reservaram: 2 });
    expect(etapas.every((e) => e.fracao === null)).toBe(true);
  });

  it("a etapa de reservas pode passar de 100% (reservas de quem não foi contado)", () => {
    const etapas = etapasDoFunil({ visitantes: 4, escolheramServico: 2, escolheramHorario: 1, reservaram: 5 });
    expect(etapas[3].fracao).toBe(1.25);
  });
});

describe("larguraDaBarra", () => {
  it("é a fração em porcentagem, limitada entre 0 e 100", () => {
    const [primeira, , , ultima] = etapasDoFunil({ visitantes: 4, escolheramServico: 2, escolheramHorario: 1, reservaram: 5 });
    expect(larguraDaBarra(primeira)).toBe(100);
    expect(larguraDaBarra(ultima)).toBe(100);
  });

  it("sem base, barra zerada", () => {
    const [primeira] = etapasDoFunil({ visitantes: 0, escolheramServico: 0, escolheramHorario: 0, reservaram: 0 });
    expect(larguraDaBarra(primeira)).toBe(0);
  });
});
