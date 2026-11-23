/**
 * Arte da demonstração (Navalha do Odair), desenhada em SVG aqui no código. Sem texto, sem fotos e
 * sem rostos: só ícones de barbearia e formas do Bilhete, na paleta do tema Laranja (o mais próximo
 * do vermelho do protótipo entre os 6 temas de negócio).
 *
 * O seed converte cada SVG em PNG (sharp) e grava pelo pipeline de imagens do app (perfil, galeria
 * ou banner), como qualquer upload. Nada é baixado da internet e nenhum arquivo entra no repositório.
 */

/** Cores da arte: tema Laranja do Bilhete e a família do papel (creme, amarelo, tinta). */
export const PALETA_ARTE = {
  laranja: "#A83C0B",
  laranjaFundo: "#7E2B06",
  laranjaClaro: "#FFAB7A",
  amarelo: "#FFE66B",
  creme: "#FFFDF2",
  tinta: "#14110A",
} as const;

const P = PALETA_ARTE;

/** Capas dos serviços da demo (uma por serviço). */
export type CapaServico = "corte-e-barba" | "corte-na-tesoura" | "barba-toalha-quente" | "acerto-pezinho";

/** Ícones de barbearia; cada um é centrado na origem e cabe em ~300 unidades. */
function tesoura(cor: string): string {
  return `<g fill="none" stroke="${cor}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="-72" cy="112" r="56"/>
    <circle cx="72" cy="112" r="56"/>
    <path d="M-46 62 L96 -146 M46 62 L-96 -146"/>
  </g>`;
}

function navalha(lamina: string, cabo: string): string {
  return `<path fill="${lamina}" d="M-40 -150 Q0 -192 40 -150 L46 -26 L-46 -26 Z"/>
    <rect x="-30" y="-30" width="60" height="190" rx="24" fill="${cabo}"/>
    <circle cx="0" cy="-26" r="12" fill="${cabo}"/>`;
}

function toalha(tecido: string, listra: string, vapor: string): string {
  const fiapos = [-70, 0, 70]
    .map((x) => `<path d="M${x} -112 q-24 -34 0 -68 t0 -68" fill="none" stroke="${vapor}" stroke-width="14" stroke-linecap="round"/>`)
    .join("");
  return `${fiapos}
    <rect x="-150" y="-70" width="300" height="150" rx="36" fill="${tecido}"/>
    <rect x="-150" y="-40" width="300" height="22" fill="${listra}"/>
    <rect x="-150" y="30" width="300" height="22" fill="${listra}"/>`;
}

function aparador(corpo: string, lamina: string, detalhe: string): string {
  const dentes = [0, 1, 2, 3, 4]
    .map((i) => `<rect x="${-40 + i * 20}" y="62" width="8" height="62" rx="2" fill="${detalhe}"/>`)
    .join("");
  return `<rect x="-62" y="-170" width="124" height="230" rx="46" fill="${corpo}"/>
    <rect x="-48" y="56" width="96" height="74" rx="10" fill="${lamina}"/>
    ${dentes}
    <circle cx="0" cy="-110" r="18" fill="${detalhe}"/>`;
}

/** Posiciona e gira um desenho de ícone. */
function posicionar(x: number, y: number, escala: number, rotacao: number, conteudo: string): string {
  return `<g transform="translate(${x} ${y}) rotate(${rotacao}) scale(${escala})">${conteudo}</g>`;
}

function envelope(largura: number, altura: number, conteudo: string, defs = ""): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}">${defs}${conteudo}</svg>`;
}

/** Logo (512×512): navalha creme sobre laranja, com a picote do bilhete (linha tracejada). */
export function svgLogo(): string {
  return envelope(
    512,
    512,
    `<rect width="512" height="512" fill="${P.laranja}"/>
    <path d="M372 0 V512" stroke="${P.amarelo}" stroke-width="10" stroke-dasharray="22 22"/>
    ${posicionar(206, 262, 0.95, -32, navalha(P.creme, P.amarelo))}`,
  );
}

/** Foto de perfil (512×512) de cada profissional: um ícone sobre cor de fundo, sem rosto. */
export function svgAvatar(icone: "navalha" | "tesoura" | "aparador"): string {
  const fundo: Record<typeof icone, string> = { navalha: P.laranja, tesoura: P.laranjaFundo, aparador: P.amarelo };
  const desenho = {
    navalha: navalha(P.creme, P.amarelo),
    tesoura: tesoura(P.amarelo),
    aparador: aparador(P.tinta, P.laranja, P.amarelo),
  }[icone];
  return envelope(512, 512, `<rect width="512" height="512" fill="${fundo[icone]}"/>${posicionar(256, 256, 0.95, 0, desenho)}`);
}

/** Capa de um serviço (1200×900): ícone grande sobre a cor do serviço, sem texto. */
export function svgCapaDoServico(capa: CapaServico): string {
  const fundos: Record<CapaServico, string> = {
    "corte-e-barba": P.laranja,
    "corte-na-tesoura": P.amarelo,
    "barba-toalha-quente": P.laranjaFundo,
    "acerto-pezinho": P.tinta,
  };
  const fundo = fundos[capa];
  const conteudo: Record<CapaServico, string> = {
    "corte-e-barba": `<circle cx="600" cy="450" r="330" fill="none" stroke="${P.amarelo}" stroke-opacity=".35" stroke-width="6" stroke-dasharray="18 18"/>
      ${posicionar(420, 460, 1.5, -10, tesoura(P.creme))}
      ${posicionar(800, 450, 1.5, 14, navalha(P.creme, P.amarelo))}`,
    "corte-na-tesoura": `<path d="M170 0 V900" stroke="${P.laranja}" stroke-width="8" stroke-dasharray="26 26" stroke-opacity=".5"/>
      ${posicionar(600, 450, 1.7, 0, tesoura(P.tinta))}`,
    "barba-toalha-quente": `${posicionar(600, 500, 1.6, 0, toalha(P.creme, P.laranjaClaro, P.amarelo))}`,
    "acerto-pezinho": `<path d="M0 450 H1200" stroke="${P.amarelo}" stroke-width="4" stroke-dasharray="20 14" stroke-opacity=".55"/>
      ${posicionar(600, 450, 1.9, -18, aparador(P.amarelo, P.creme, P.laranja))}`,
  };
  return envelope(1200, 900, `<rect width="1200" height="900" fill="${fundo}"/>${conteudo[capa]}`);
}

/** Banner de fundo (1600×900): gradiente laranja, bilhetes e listras ao fundo. Sem texto. */
export function svgBanner(): string {
  const defs = `<defs>
    <linearGradient id="fundo" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${P.laranja}"/>
      <stop offset="1" stop-color="${P.laranjaFundo}"/>
    </linearGradient>
  </defs>`;
  const bilhete = (x: number, y: number, rotacao: number): string => `
    <g transform="translate(${x} ${y}) rotate(${rotacao})" opacity=".14">
      <rect x="0" y="0" width="420" height="160" rx="24" fill="${P.creme}"/>
      <path d="M300 14 V146" stroke="${P.laranjaFundo}" stroke-width="5" stroke-dasharray="12 12"/>
    </g>`;
  const listras = [0, 1, 2, 3, 4, 5]
    .map((i) => `<rect x="${-200 + i * 150}" y="-100" width="64" height="1200" fill="${P.creme}" opacity=".07"/>`)
    .join("");
  return envelope(
    1600,
    900,
    `<rect width="1600" height="900" fill="url(#fundo)"/>
    <g transform="rotate(-14 800 450)">${listras}</g>
    ${bilhete(160, 120, -8)}
    ${bilhete(1030, 600, 6)}
    ${bilhete(640, 690, -3)}
    <g opacity=".1">${posicionar(1290, 430, 2.5, 22, navalha(P.creme, P.creme))}</g>`,
    defs,
  );
}
