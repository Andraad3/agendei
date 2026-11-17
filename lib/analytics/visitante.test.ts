import { describe, expect, it } from "vitest";
import { diaUtc, visitorIdDe } from "./visitante";

const base = {
  segredo: "segredo-de-teste",
  instante: new Date("2026-11-17T15:00:00.000Z"),
  slug: "barbearia-do-ze",
  ip: "203.0.113.7",
  userAgent: "Mozilla/5.0 Chrome/120",
};

describe("visitorIdDe", () => {
  it("tem 32 caracteres hexadecimais", () => {
    expect(visitorIdDe(base)).toMatch(/^[0-9a-f]{32}$/);
  });

  it("é determinístico para a mesma entrada no mesmo dia", () => {
    expect(visitorIdDe(base)).toBe(visitorIdDe({ ...base }));
  });

  it("muda no dia seguinte (UTC), mesmo com o resto igual", () => {
    const amanha = { ...base, instante: new Date("2026-11-18T00:01:00.000Z") };
    expect(visitorIdDe(amanha)).not.toBe(visitorIdDe(base));
  });

  it("instantes do mesmo dia UTC dão o mesmo id", () => {
    const outraHora = { ...base, instante: new Date("2026-11-17T23:59:00.000Z") };
    expect(visitorIdDe(outraHora)).toBe(visitorIdDe(base));
  });

  it("muda com o IP, o user agent, o slug e o segredo", () => {
    const original = visitorIdDe(base);
    expect(visitorIdDe({ ...base, ip: "198.51.100.1" })).not.toBe(original);
    expect(visitorIdDe({ ...base, userAgent: "Mozilla/5.0 Firefox/121" })).not.toBe(original);
    expect(visitorIdDe({ ...base, slug: "outro-negocio" })).not.toBe(original);
    expect(visitorIdDe({ ...base, segredo: "outro" })).not.toBe(original);
  });

  it("não contém o IP nem o user agent em claro", () => {
    const id = visitorIdDe(base);
    expect(id).not.toContain("203");
    expect(id).not.toContain("Chrome");
  });
});

describe("diaUtc", () => {
  it("usa o dia UTC, não o local", () => {
    expect(diaUtc(new Date("2026-11-17T23:30:00.000-03:00"))).toBe("2026-11-18");
  });
});
