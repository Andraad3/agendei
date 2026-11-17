import { describe, expect, it } from "vitest";
import {
  PERIODO_PADRAO,
  diasDoIntervalo,
  instantesDoIntervalo,
  intervalosDoPeriodo,
  lerPeriodo,
} from "./periodo";

describe("lerPeriodo", () => {
  it("aceita só 7, 30 e 90", () => {
    expect(lerPeriodo("7")).toBe(7);
    expect(lerPeriodo("30")).toBe(30);
    expect(lerPeriodo("90")).toBe(90);
  });

  it("valor inválido cai no padrão (30)", () => {
    expect(lerPeriodo(undefined)).toBe(PERIODO_PADRAO);
    expect(lerPeriodo(null)).toBe(30);
    expect(lerPeriodo("")).toBe(30);
    expect(lerPeriodo("15")).toBe(30);
    expect(lerPeriodo("abc")).toBe(30);
    expect(lerPeriodo("7.5")).toBe(30);
    expect(lerPeriodo("-7")).toBe(30);
  });

  it("com valores repetidos na URL, vale o primeiro", () => {
    expect(lerPeriodo(["90", "7"])).toBe(90);
    expect(lerPeriodo(["abc", "7"])).toBe(30);
  });
});

describe("intervalosDoPeriodo", () => {
  it("os últimos 7 dias incluem hoje (7 dias no total)", () => {
    const { atual } = intervalosDoPeriodo("2026-11-17", 7);
    expect(atual).toEqual({ de: "2026-11-11", ate: "2026-11-17" });
    expect(diasDoIntervalo(atual)).toHaveLength(7);
  });

  it("o período anterior é do mesmo tamanho e termina na véspera do atual", () => {
    const { anterior } = intervalosDoPeriodo("2026-11-17", 7);
    expect(anterior).toEqual({ de: "2026-11-04", ate: "2026-11-10" });
    expect(diasDoIntervalo(anterior)).toHaveLength(7);
  });

  it("90 dias atravessam meses e anos", () => {
    const { atual, anterior } = intervalosDoPeriodo("2026-01-10", 90);
    expect(atual.de).toBe("2025-10-13");
    expect(atual.ate).toBe("2026-01-10");
    expect(anterior.ate).toBe("2025-10-12");
    expect(diasDoIntervalo(anterior)).toHaveLength(90);
  });

  it("recusa dias que não são inteiros positivos", () => {
    expect(() => intervalosDoPeriodo("2026-11-17", 0)).toThrow(RangeError);
    expect(() => intervalosDoPeriodo("2026-11-17", 2.5)).toThrow(RangeError);
  });
});

describe("instantesDoIntervalo (fuso do negócio)", () => {
  it("São Paulo (UTC-3, sem horário de verão): dia inteiro local", () => {
    const { inicio, fim } = instantesDoIntervalo({ de: "2026-11-17", ate: "2026-11-17" }, "America/Sao_Paulo");
    expect(inicio.toISOString()).toBe("2026-11-17T03:00:00.000Z");
    expect(fim.toISOString()).toBe("2026-11-18T03:00:00.000Z");
  });

  it("New_York com horário de verão: a semana de 2026-03-04 a 03-10 tem 167 horas, não 168", () => {
    // Em 8 de março de 2026 o relógio pula de 02:00 (EST, UTC-5) para 03:00 (EDT, UTC-4).
    const { inicio, fim } = instantesDoIntervalo({ de: "2026-03-04", ate: "2026-03-10" }, "America/New_York");
    expect(inicio.toISOString()).toBe("2026-03-04T05:00:00.000Z");
    expect(fim.toISOString()).toBe("2026-03-11T04:00:00.000Z");
    expect((fim.getTime() - inicio.getTime()) / 3_600_000).toBe(167);
  });

  it("New_York: o dia da virada tem 23 horas", () => {
    const { inicio, fim } = instantesDoIntervalo({ de: "2026-03-08", ate: "2026-03-08" }, "America/New_York");
    expect((fim.getTime() - inicio.getTime()) / 3_600_000).toBe(23);
  });

  it("New_York: a lista de dias do período de virada não repete nem pula o dia 8", () => {
    const { atual } = intervalosDoPeriodo("2026-03-10", 7);
    const dias = diasDoIntervalo(atual);
    expect(dias.filter((d) => d === "2026-03-08")).toHaveLength(1);
    expect(dias[0]).toBe("2026-03-04");
    expect(dias.at(-1)).toBe("2026-03-10");
  });
});
