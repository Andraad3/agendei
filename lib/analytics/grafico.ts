/**
 * Geometria dos gráficos diários (SVG feito à mão, sem biblioteca). Função pura: recebe uma série
 * por dia e devolve coordenadas, marcas e o texto do `aria-label`. O componente só desenha.
 *
 * Cada gráfico tem a própria escala (visitantes e reservas são contagens de grandezas diferentes).
 * Os rótulos de texto NÃO vão dentro do SVG: o SVG escala com a largura da tela, e o texto
 * escalaria junto. Eles são HTML posicionados em porcentagem sobre o viewBox (ver o componente).
 */

export type PontoDaSerie = { dia: string; valor: number };

export type Margens = { topo: number; direita: number; base: number; esquerda: number };

export type BarraDoGrafico = { dia: string; x: number; y: number; largura: number; altura: number; valor: number };
export type MarcaY = { valor: number; y: number };
export type MarcaX = { dia: string; x: number; rotulo: string };

export type GeometriaDeBarras = {
  largura: number;
  altura: number;
  maximo: number;
  marcasY: MarcaY[];
  barras: BarraDoGrafico[];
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

/** Barras de uma série diária, com escala própria. */
export function geometriaDeBarras(
  serie: readonly PontoDaSerie[],
  largura: number,
  altura: number,
  margens: Margens = { topo: 8, direita: 8, base: 6, esquerda: 36 },
): GeometriaDeBarras {
  const areaLargura = Math.max(1, largura - margens.esquerda - margens.direita);
  const areaAltura = Math.max(1, altura - margens.topo - margens.base);
  const maximo = escalaMaxima(serie.map((p) => p.valor));
  const yDe = (valor: number) => margens.topo + areaAltura - (valor / maximo) * areaAltura;

  const n = serie.length;
  const passo = n > 0 ? areaLargura / n : areaLargura;
  const larguraBarra = Math.max(1, passo * 0.6);
  const xDoCentro = (i: number) => margens.esquerda + passo * i + passo / 2;

  const barras: BarraDoGrafico[] = serie.map((p, i) => {
    const y = yDe(p.valor);
    return {
      dia: p.dia,
      x: xDoCentro(i) - larguraBarra / 2,
      y,
      largura: larguraBarra,
      altura: margens.topo + areaAltura - y,
      valor: p.valor,
    };
  });

  const marcasX: MarcaX[] = indicesDasMarcasX(n).map((i) => ({
    dia: serie[i].dia,
    x: xDoCentro(i),
    rotulo: rotuloDaData(serie[i].dia),
  }));

  return {
    largura,
    altura,
    maximo,
    marcasY: [0, maximo / 2, maximo].map((valor) => ({ valor, y: yDe(valor) })),
    barras,
    marcasX,
  };
}

/**
 * Texto do `aria-label` de um gráfico: total e dia de pico. Ex.: "Visitantes por dia, nos últimos
 * 30 dias: 791 no total, pico de 52 em 12/11."
 */
export function resumoDaSerie(serie: readonly PontoDaSerie[], nome: string, rotuloPeriodo: string): string {
  const total = serie.reduce((soma, p) => soma + p.valor, 0);
  const pico = serie.reduce<PontoDaSerie | null>((maior, p) => (maior === null || p.valor > maior.valor ? p : maior), null);
  const partePico = pico && pico.valor > 0 ? `, pico de ${pico.valor} em ${rotuloDaData(pico.dia)}` : "";
  return `${nome} por dia, ${rotuloPeriodo}: ${total} no total${partePico}.`;
}
