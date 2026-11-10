import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS, isReservedSlug, slugify } from "@/lib/slug";

describe("slugify", () => {
  it("remove acentos e troca espaços por hífen", () => {
    expect(slugify("Barbearia do Zé")).toBe("barbearia-do-ze");
  });

  it("colapsa separadores e apara as pontas", () => {
    expect(slugify("  Studio  &  Tattoo!! ")).toBe("studio-tattoo");
  });

  it("preserva números", () => {
    expect(slugify("Quadra 7 Society")).toBe("quadra-7-society");
  });
});

describe("isReservedSlug", () => {
  it.each(["painel", "login", "logout", "auth", "api", "reserva", "_next", "favicon.ico"])(
    "recusa o slug reservado %s",
    (slug) => {
      expect(isReservedSlug(slug)).toBe(true);
    },
  );

  it("ignora maiúsculas ao comparar", () => {
    expect(isReservedSlug("Painel")).toBe(true);
  });

  it("aceita slugs comuns, inclusive os que só começam igual a uma reserva", () => {
    expect(isReservedSlug("barbearia-do-ze")).toBe(false);
    expect(isReservedSlug("painelista")).toBe(false);
    expect(isReservedSlug("login-studio")).toBe(false);
  });

  it("toda entrada da lista é reconhecida", () => {
    for (const slug of RESERVED_SLUGS) {
      expect(isReservedSlug(slug)).toBe(true);
    }
  });
});
