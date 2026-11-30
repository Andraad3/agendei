/**
 * Capturas reais do produto usadas na landing (public/landing/*.webp). Fonte única: o script
 * scripts/capturas-landing.ts gera os arquivos com estas medidas, e a landing usa as mesmas
 * medidas em next/image (width/height), para não haver salto de layout.
 */

/** Viewport e escala de cada captura. A imagem final tem `viewport × escala` pixels, salvo recorte (agenda). */
type Captura = {
  arquivo: string;
  largura: number;
  altura: number;
  viewport: { width: number; height: number };
  escala: number;
};

export const CAPTURAS = {
  /** Página pública da demo, no celular (390 px a 2x: nítida na tela de alta densidade). */
  publica: {
    arquivo: "publica-celular.webp",
    largura: 780,
    altura: 1688,
    viewport: { width: 390, height: 844 },
    escala: 2,
  },
  /**
   * Agenda do painel do dono, visão Dia do dia mais cheio da demo. Captura em desktop e recorta só
   * a grade (cabeçalho dos profissionais até a linha das 18h): por isso a imagem é menor que o viewport.
   */
  agenda: {
    arquivo: "painel-agenda.webp",
    largura: 1088,
    altura: 1309,
    viewport: { width: 1440, height: 900 },
    escala: 1,
  },
  /** Desempenho do painel do dono, em desktop. */
  desempenho: {
    arquivo: "painel-desempenho.webp",
    largura: 1440,
    altura: 900,
    viewport: { width: 1440, height: 900 },
    escala: 1,
  },
} satisfies Record<string, Captura>;

export type ChaveDaCaptura = keyof typeof CAPTURAS;

/** Caminho público (o que o <Image src> usa). */
export function caminhoDaCaptura(chave: ChaveDaCaptura): string {
  return `/landing/${CAPTURAS[chave].arquivo}`;
}
