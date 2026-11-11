import { describe, expect, it } from "vitest";
import { colorFor, colorsForOrderedKeys, DISTINCT_COLOR_ORDER, getAvatarIdentity } from "./avatar";

describe("getAvatarIdentity", () => {
  it("normaliza espaços e preserva iniciais acentuadas", () => {
    expect(getAvatarIdentity("  Érica   Ávila ").initials).toBe("ÉÁ");
  });

  it("deriva uma cor estável do nome normalizado", () => {
    expect(getAvatarIdentity("Ana  Souza")).toEqual(getAvatarIdentity(" Ana Souza "));
  });

  it("usa fallback para nome vazio", () => {
    expect(getAvatarIdentity("   ").initials).toBe("?");
  });
});

describe("colorFor", () => {
  it("mapeia ids de forma determinística e ignora espaços e caixa", () => {
    expect(colorFor("staff-123")).toBe(colorFor("staff-123"));
    expect(colorFor(" Serviço ")).toBe(colorFor("serviço"));
  });
  it("usa todas as categorias da paleta", () => {
    const ids = Array.from({ length: 8 }, (_, index) => `id-${index}`);
    expect(new Set(colorsForOrderedKeys(ids).values()).size).toBe(8);
    expect([...colorsForOrderedKeys(ids).values()]).toEqual(DISTINCT_COLOR_ORDER);
  });
});
