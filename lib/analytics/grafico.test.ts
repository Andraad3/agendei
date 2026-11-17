import { describe, expect, it } from "vitest";
import {
  escalaMaxima,
  geometriaDeBarras,
  indicesDasMarcasX,
  resumoDaSerie,
  rotuloDaData,
  type PontoDaSerie,
} from "./grafico";

const SERIE: PontoDaSerie[] = [
  { dia: "2026-11-15", valor: 10 },
  { dia: "2026-11-16", valor: 0 },
  { dia: "2026-11-17", valor: 37 },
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

describe("geometriaDeBarras", () => {
  it("uma barra por dia; altura proporcional ao maior valor da série", () => {
    const g = geometriaDeBarras(SERIE, 600, 200);
    expect(g.barras).toHaveLength(3);
    expect(g.maximo).toBe(50);
    expect(g.barras[2].altura).toBeGreaterThan(g.barras[0].altura);
    expect(g.barras[1].altura).toBe(0);
  });

  it("escala própria: a série de reservas (valores pequenos) usa a sua escala, não a dos visitantes", () => {
    const reservas = [
      { dia: "2026-11-15", valor: 2 },
      { dia: "2026-11-16", valor: 3 },
    ];
    const g = geometriaDeBarras(reservas, 600, 200);
    expect(g.maximo).toBe(5);
    expect(g.barras[1].altura).toBeGreaterThan(g.barras[0].altura);
  });

  it("eixo Y com três marcas: zero, metade e o teto", () => {
    const g = geometriaDeBarras(SERIE, 600, 200);
    expect(g.marcasY.map((m) => m.valor)).toEqual([0, 25, 50]);
  });

  it("marcas X com o rótulo dd/mm e a posição do centro do dia", () => {
    const g = geometriaDeBarras(SERIE, 600, 200);
    expect(g.marcasX.map((m) => m.rotulo)).toEqual(["15/11", "16/11", "17/11"]);
    expect(g.marcasX[0].x).toBeLessThan(g.marcasX[2].x);
  });

  it("sem dias, sem barras nem marcas", () => {
    const g = geometriaDeBarras([], 600, 200);
    expect(g.barras).toEqual([]);
    expect(g.marcasX).toEqual([]);
  });
});

describe("resumoDaSerie e rotuloDaData", () => {
  it("rótulo dd/mm", () => {
    expect(rotuloDaData("2026-11-05")).toBe("05/11");
  });

  it("resume o total e o pico, com o nome da série", () => {
    expect(resumoDaSerie(SERIE, "Visitantes", "nos últimos 3 dias")).toBe(
      "Visitantes por dia, nos últimos 3 dias: 47 no total, pico de 37 em 17/11.",
    );
  });

  it("sem movimento, não cita pico", () => {
    expect(resumoDaSerie([{ dia: "2026-11-01", valor: 0 }], "Reservas", "no dia")).toBe(
      "Reservas por dia, no dia: 0 no total.",
    );
  });
});
