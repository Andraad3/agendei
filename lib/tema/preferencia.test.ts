import { describe, expect, it } from "vitest";
import { atributoDoTema, lerPreferencia } from "./preferencia";

describe("preferência de tema", () => {
  it("aceita só valores conhecidos e cai no sistema", () => {
    expect(lerPreferencia("escuro")).toBe("escuro");
    expect(lerPreferencia("azul")).toBe("sistema");
    expect(lerPreferencia(null)).toBe("sistema");
  });
  it("sistema remove o atributo", () => {
    expect(atributoDoTema("sistema")).toBeNull();
    expect(atributoDoTema("claro")).toBe("claro");
  });
});
