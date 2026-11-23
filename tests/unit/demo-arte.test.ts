import { describe, expect, it } from "vitest";
import { PALETA_ARTE, svgAvatar, svgBanner, svgCapaDoServico, svgLogo, type CapaServico } from "../../scripts/demo/arte";

// Arte da demonstração: SVG puro, sem texto (nada de "exemplo" nem "placeholder"), na paleta fechada
// do tema Laranja do Bilhete, com as dimensões que o pipeline de imagens espera.

const CORES_PERMITIDAS = new Set(Object.values(PALETA_ARTE).map((cor) => cor.toLowerCase()));

const CAPAS: CapaServico[] = ["corte-e-barba", "corte-na-tesoura", "barba-toalha-quente", "acerto-pezinho"];

function imagens(): { nome: string; svg: string; largura: number; altura: number }[] {
  return [
    { nome: "logo", svg: svgLogo(), largura: 512, altura: 512 },
    { nome: "avatar navalha", svg: svgAvatar("navalha"), largura: 512, altura: 512 },
    { nome: "avatar tesoura", svg: svgAvatar("tesoura"), largura: 512, altura: 512 },
    { nome: "avatar aparador", svg: svgAvatar("aparador"), largura: 512, altura: 512 },
    ...CAPAS.map((capa) => ({ nome: `capa ${capa}`, svg: svgCapaDoServico(capa), largura: 1200, altura: 900 })),
    { nome: "banner", svg: svgBanner(), largura: 1600, altura: 900 },
  ];
}

describe("arte da demonstração", () => {
  for (const imagem of imagens()) {
    describe(imagem.nome, () => {
      it("é um SVG com as dimensões esperadas", () => {
        expect(imagem.svg.startsWith("<svg ")).toBe(true);
        expect(imagem.svg).toContain(`width="${imagem.largura}" height="${imagem.altura}"`);
        expect(imagem.svg.trimEnd().endsWith("</svg>")).toBe(true);
      });

      it("não tem texto nem palavras de placeholder", () => {
        expect(imagem.svg).not.toMatch(/<text[\s>]/);
        expect(imagem.svg).not.toMatch(/exemplo|placeholder|foto de/i);
      });

      it("usa só as cores da paleta do Laranja", () => {
        const cores = [...imagem.svg.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toLowerCase());
        expect(cores.length).toBeGreaterThan(0);
        for (const cor of cores) expect(CORES_PERMITIDAS.has(cor), `cor ${cor}`).toBe(true);
      });
    });
  }

  it("cada capa tem arte diferente", () => {
    const svgs = CAPAS.map((capa) => svgCapaDoServico(capa));
    expect(new Set(svgs).size).toBe(CAPAS.length);
  });
});
