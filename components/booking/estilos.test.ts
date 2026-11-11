import { describe, expect, it } from "vitest";
import { accentNeighbor, ACCENT_NEIGHBORS, estiloDestaque } from "./estilos";

describe("pares de cores de destaque", () => {
  it("usa vizinhos fixos e válidos para cada acento permitido", () => {
    expect(ACCENT_NEIGHBORS).toEqual({
      blue: "purple",
      green: "teal",
      orange: "pink",
      purple: "pink",
      pink: "orange",
      teal: "blue",
    });
    expect(accentNeighbor("desconhecida")).toBe("purple");
    for (const [accent, neighbor] of Object.entries(ACCENT_NEIGHBORS)) {
      expect(String((estiloDestaque(accent) as Record<string, string>)["--accent-neighbor"])).toMatch(/^#[0-9a-f]{6}$/i);
      expect(accentNeighbor(accent)).toBe(neighbor);
    }
  });
});
