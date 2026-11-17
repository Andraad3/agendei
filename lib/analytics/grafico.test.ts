import { describe, expect, it } from "vitest";
import { escalaMaxima, geometriaDoGrafico, indicesDasMarcasX, resumoDoGrafico, rotuloDaData, type PontoDoDia } from "./grafico";

const DIAS: PontoDoDia[] = [
  { dia: "2026-11-15", visitantes: 10, reservas: 1 },
  { dia: "2026-11-16", visitantes: 0, reservas: 0 },
  { dia: "2026-11-17", visitantes: 37, reservas: 4 },
];

describe("escalaMaxima", () => {
  it("sem dados, a escala é 1", () => {
    expect(escalaMaxima([0, 0])).toBe(1);
    expect(escalaMaxima([])).toBe(1);
  });

  it("arredonda para o degrau 1, 2, 5 ou 10 seguinte", () => {
    expect(escalaMaxima([3])).toBe(5);
    expect(escalaMaxima([37])).toBe(50);
    expect(escalaMaxima([100])).toBe(100);
    expect(escalaMaxima([101])).toBe(200);
    expect(escalaMaxima([7])).toBe(10);
  });
});

describe("indicesDasMarcasX", () => {
  it("poucos dias: todos", () => {
    expect(indicesDasMarcasX(3)).toEqual([0, 1, 2]);
  });

  it("muitos dias: no máximo 5 marcas, sempre com a primeira e a última", () => {
    const indices = indicesDasMarcasX(30);
    expect(indices.length).toBeLessThanOrEqual(5);
    expect(indices[0]).toBe(0);
    expect(indices.at(-1)).toBe(29);
  });

  it("sem dias, nenhuma marca", () => {
    expect(indicesDasMarcasX(0)).toEqual([]);
  });
});

describe("geometriaDoGrafico", () => {
  it("uma barra por dia, alturas proporcionais ao maior dia", () => {
    const g = geometriaDoGrafico(DIAS, 600, 200);
    expect(g.barras).toHaveLength(3);
    expect(g.maximo).toBe(50);
    const maior = g.barras[2];
    const meio = g.barras[0];
    expect(maior.altura).toBeGreaterThan(meio.altura);
    expect(g.barras[1].altura).toBe(0);
  });

  it("linha de reservas começa com M e tem um ponto por dia", () => {
    const g = geometriaDoGrafico(DIAS, 600, 200);
    expect(g.pontos).toHaveLength(3);
    expect(g.caminhoReservas.startsWith("M")).toBe(true);
    expect(g.caminhoReservas.match(/[ML]/g)).toHaveLength(3);
  });

  it("sem dias, caminho vazio e sem marcas", () => {
    const g = geometriaDoGrafico([], 600, 200);
    expect(g.caminhoReservas).toBe("");
    expect(g.marcasX).toEqual([]);
    expect(g.barras).toEqual([]);
  });

  it("reservas usam a mesma escala dos visitantes (y igual para o mesmo valor)", () => {
    const g = geometriaDoGrafico([{ dia: "2026-11-01", visitantes: 20, reservas: 20 }], 600, 200);
    expect(g.pontos[0].y).toBe(g.barras[0].y);
  });

  it("eixo Y tem três marcas: zero, metade e o teto", () => {
    const g = geometriaDoGrafico(DIAS, 600, 200);
    expect(g.marcasY.map((m) => m.valor)).toEqual([0, 25, 50]);
  });
});

describe("resumoDoGrafico e rotuloDaData", () => {
  it("rótulo dd/mm", () => {
    expect(rotuloDaData("2026-11-05")).toBe("05/11");
  });

  it("resume total de visitantes, pico e reservas", () => {
    expect(resumoDoGrafico(DIAS, "nos últimos 3 dias")).toBe(
      "Visitantes e reservas por dia, nos últimos 3 dias: 47 visitantes (pico de 37 em 17/11) e 5 reservas.",
    );
  });

  it("sem visitas, não cita pico", () => {
    expect(resumoDoGrafico([{ dia: "2026-11-01", visitantes: 0, reservas: 0 }], "no dia")).toBe(
      "Visitantes e reservas por dia, no dia: 0 visitantes e 0 reservas.",
    );
  });
});
