/** Contraste WCAG 2.x entre duas cores opacas em hexadecimal (#RRGGBB). */
export function luminancia(hex: string): number {
  const valor = /^#([0-9a-f]{6})$/i.exec(hex)?.[1];
  if (!valor) throw new Error(`Cor inválida: ${hex}`);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const canal = Number.parseInt(valor.slice(i, i + 2), 16) / 255;
    return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [maior, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (maior + 0.05) / (menor + 0.05);
}

/** Mínimos AA: texto normal e componentes de interface/texto grande. */
export const AA_TEXTO = 4.5;
export const AA_INTERFACE = 3;
