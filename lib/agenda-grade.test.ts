import { describe, expect, it } from "vitest";
import { distribuirSobreposicoes, expedienteDoDia, projetorDoDia } from "./agenda-grade";

describe("grade de horas", () => {
  it("recorta um intervalo que cruza a meia-noite no fuso do negócio", () => {
    const start = new Date("2026-11-24T02:45:00Z");
    const end = new Date("2026-11-24T03:30:00Z");
    expect(projetorDoDia("2026-11-23", "America/Fortaleza")(start, end)).toEqual({ start: 1425, end: 1440 });
    expect(projetorDoDia("2026-11-24", "America/Fortaleza")(start, end)).toEqual({ start: 0, end: 30 });
    expect(projetorDoDia("2026-11-25", "America/Fortaleza")(start, end)).toBeNull();
  });

  it("trata horários sobrepostos da equipe como um expediente contínuo", () => {
    const equipe = {
      a: { horarios: [{ weekday: 2, start_time: "10:00", end_time: "13:00" }], bloqueios: [] },
      b: { horarios: [{ weekday: 2, start_time: "12:00", end_time: "16:00" }], bloqueios: [] },
    };
    expect(expedienteDoDia(equipe, ["a", "b"], "2026-11-24")).toEqual([{ start: 600, end: 960 }]);
  });

  it("separa reservas simultâneas e reaproveita pistas após o fim", () => {
    expect(distribuirSobreposicoes([
      { start: 0, end: 35 },
      { start: 10, end: 25 },
      { start: 25, end: 40 },
      { start: 40, end: 55 },
    ])).toEqual([
      { start: 0, end: 35, pista: 0, pistas: 2 },
      { start: 10, end: 25, pista: 1, pistas: 2 },
      { start: 25, end: 40, pista: 1, pistas: 2 },
      { start: 40, end: 55, pista: 0, pistas: 1 },
    ]);
  });
});
