import { describe, expect, it } from "vitest";
import { slugify } from "@/lib/slug";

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
