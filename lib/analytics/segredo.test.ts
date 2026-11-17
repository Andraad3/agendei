import { describe, expect, it } from "vitest";
import { obterSegredoDoAnalytics } from "./segredo";

describe("obterSegredoDoAnalytics", () => {
  it("usa ANALYTICS_SECRET quando definido", () => {
    expect(obterSegredoDoAnalytics({ ANALYTICS_SECRET: "valor-real" }, () => {})).toBe("valor-real");
  });

  it("em produção, sem o segredo, lança erro (nunca assinar com valor conhecido)", () => {
    expect(() => obterSegredoDoAnalytics({ NODE_ENV: "production" }, () => {})).toThrow(/ANALYTICS_SECRET/);
  });

  it("fora de produção, usa o de dev e avisa uma vez só", () => {
    const avisos: string[] = [];
    const valor = obterSegredoDoAnalytics({ NODE_ENV: "development" }, (m) => avisos.push(m));
    expect(valor.length).toBeGreaterThan(10);
    expect(avisos).toHaveLength(1);
    obterSegredoDoAnalytics({ NODE_ENV: "development" }, (m) => avisos.push(m));
    expect(avisos).toHaveLength(1);
  });
});
