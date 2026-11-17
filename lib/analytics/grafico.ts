/**
 * Geometria do gráfico diário (SVG feito à mão, sem biblioteca). Função pura: recebe os dias e
 * devolve coordenadas, marcas e o texto do `aria-label`. O componente só desenha.
 *
 *   - barras: visitantes por dia;
 *   - linha com pontos: reservas por dia (na mesma escala, cada uma no seu eixo de contagem).
 */

export type PontoDoDia = { dia: string; visitantes: number; reservas: number };

export type Margens = { topo: number; direita: number; base: number; esquerda: number };

export type BarraDoGrafico = { dia: string; x: number; y: number; largura: number; altura: number; valor: number };
export type PontoDoGrafico = { dia: string; x: number; y: number; valor: number };
export type MarcaY = { valor: number; y: number };
export type MarcaX = { dia: string; x: number; rotulo: string };

export type GeometriaDoGrafico = {
  largura: number;
  altura: number;
  maximo: number;
  marcasY: MarcaY[];
  barras: BarraDoGrafico[];
  pontos: PontoDoGrafico[];
  /** Caminho SVG (`d`) da linha de reservas. Vazio quando não há dias. */
  caminhoReservas: string;
  marcasX: MarcaX[];
};

/** Quantas datas aparecem no eixo X, no máximo (poucas marcas). */
const MAX_MARCAS_X = 5;

/**
 * Teto "redondo" para a escala do eixo Y: o menor valor de 1, 2 ou 5 vezes uma potência de 10 que
 * seja >= ao maior valor. Sem dados (tudo 0), a escala é 1 (o eixo ainda aparece).
 */
export function escalaMaxima(valores: readonly number[]): number {
  const maior = Math.max(0, ...valores);
  if (maior <= 0) return 1;
  const potencia = 10 ** Math.floor(Math.log10(maior));
  for (const degrau of [1, 2, 5, 10]) {
    if (degrau * potencia >= maior) return degrau * potencia;
  }
  return 10 * potencia;
}

/** "2026-11-12" para "12/11". */
export function rotuloDaData(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

/** Índices das datas que recebem rótulo no eixo X: no máximo `MAX_MARCAS_X`, sempre a primeira e a última. */
export function indicesDasMarcasX(total: number): number[] {
  if (total <= 0) return [];
  if (total <= MAX_MARCAS_X) return Array.from({ length: total }, (_, i) => i);
  const passo = Math.ceil((total - 1) / (MAX_MARCAS_X - 1));
  const indices: number[] = [];
  for (let i = 0; i < total - 1; i += passo) indices.push(i);
  indices.push(total - 1);
  return indices;
}

export function geometriaDoGrafico(
  dias: readonly PontoDoDia[],
  largura: number,
  altura: number,
  margens: Margens = { topo: 12, direita: 8, base: 26, esquerda: 36 },
): GeometriaDoGrafico {
  const areaLargura = Math.max(1, largura - margens.esquerda - margens.direita);
  const areaAltura = Math.max(1, altura - margens.topo - margens.base);
  const maximo = escalaMaxima(dias.map((d) => d.visitantes));
  const yDe = (valor: number) => margens.topo + areaAltura - (valor / maximo) * areaAltura;

  const n = dias.length;
  const passo = n > 0 ? areaLargura / n : areaLargura;
  const larguraBarra = Math.max(1, passo * 0.6);
  const xDoCentro = (i: number) => margens.esquerda + passo * i + passo / 2;

  const barras: BarraDoGrafico[] = dias.map((d, i) => {
    const y = yDe(d.visitantes);
    return {
      dia: d.dia,
      x: xDoCentro(i) - larguraBarra / 2,
      y,
      largura: larguraBarra,
      altura: margens.topo + areaAltura - y,
      valor: d.visitantes,
    };
  });

  // Reservas numa segunda escala própria (mesmo teto de visitantes ficaria ilegível quando são poucas).
  const maximoReservas = escalaMaxima(dias.map((d) => d.reservas));
  const yReservasDe = (valor: number) => margens.topo + areaAltura - (valor / maximoReservas) * areaAltura;
  const pontos: PontoDoGrafico[] = dias.map((d, i) => ({
    dia: d.dia,
    x: xDoCentro(i),
    y: yReservasDe(d.reservas),
    valor: d.reservas,
  }));

  const caminhoReservas = pontos
    .map((p, i) => `${i === 0 ? "M" : "L"}${round(p.x)} ${round(p.y)}`)
    .join(" ");

  const marcasX: MarcaX[] = indicesDasMarcasX(n).map((i) => ({
    dia: dias[i].dia,
    x: xDoCentro(i),
    rotulo: rotuloDaData(dias[i].dia),
  }));

  return {
    largura,
    altura,
    maximo,
    marcasY: [0, maximo / 2, maximo].map((valor) => ({ valor, y: yDe(valor) })),
    barras,
    pontos,
    caminhoReservas: n > 0 ? caminhoReservas : "",
    marcasX,
  };
}

function round(valor: number): number {
  return Math.round(valor * 10) / 10;
}

/**
 * Texto do `aria-label` do gráfico: o total de visitantes e de reservas e o dia de pico de visitas.
 * Ex.: "Visitantes e reservas por dia nos últimos 30 dias: 412 visitantes no total (pico de 37 em
 * 12/11) e 18 reservas."
 */
export function resumoDoGrafico(dias: readonly PontoDoDia[], rotuloPeriodo: string): string {
  const totalVisitantes = dias.reduce((soma, d) => soma + d.visitantes, 0);
  const totalReservas = dias.reduce((soma, d) => soma + d.reservas, 0);
  const pico = dias.reduce<PontoDoDia | null>((maior, d) => (maior === null || d.visitantes > maior.visitantes ? d : maior), null);
  const partePico = pico && pico.visitantes > 0 ? ` (pico de ${pico.visitantes} em ${rotuloDaData(pico.dia)})` : "";
  return `Visitantes e reservas por dia, ${rotuloPeriodo}: ${totalVisitantes} visitantes${partePico} e ${totalReservas} reservas.`;
}
