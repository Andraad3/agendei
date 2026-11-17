import { geometriaDeBarras, resumoDaSerie, type GeometriaDeBarras, type PontoDaSerie } from "@/lib/analytics/grafico";
import { formatarInteiro } from "@/lib/analytics/formato";
import type { DiaDoDesempenho } from "@/lib/painel/desempenho";

/** Tamanho do viewBox de cada gráfico. O SVG escala com a tela; os rótulos não (ver abaixo). */
const LARGURA = 600;
const ALTURA = 180;
/** Margem da esquerda do viewBox, onde cabem os rótulos do eixo Y (escala com a largura do gráfico). */
const MARGENS = { topo: 8, direita: 8, base: 6, esquerda: 48 };

/**
 * Visitantes e reservas por dia: dois gráficos de barras empilhados, cada um com a própria escala,
 * sobre o mesmo eixo de datas. A tabela logo abaixo traz as duas colunas.
 */
export function GraficoDiario({ dias, rotuloPeriodo }: { dias: DiaDoDesempenho[]; rotuloPeriodo: string }) {
  const visitantes = dias.map((d): PontoDaSerie => ({ dia: d.dia, valor: d.visitantes }));
  const reservas = dias.map((d): PontoDaSerie => ({ dia: d.dia, valor: d.reservas }));

  return (
    <div className="flex flex-col gap-6">
      <GraficoDeBarras
        titulo="Visitantes por dia"
        nome="Visitantes"
        serie={visitantes}
        classeBarra="fill-blue-mid"
        rotuloPeriodo={rotuloPeriodo}
      />
      <GraficoDeBarras
        titulo="Reservas por dia"
        nome="Reservas"
        serie={reservas}
        classeBarra="fill-green-mid"
        rotuloPeriodo={rotuloPeriodo}
      />

      <details className="rounded-md border border-border bg-surface p-3 text-sm">
        <summary className="cursor-pointer font-medium text-primary">Ver como tabela</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-72 text-left text-sm">
            <caption className="sr-only">Visitantes e reservas por dia</caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted">
                <th scope="col" className="py-2 pr-3 font-semibold">Dia</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Visitantes</th>
                <th scope="col" className="py-2 text-right font-semibold">Reservas</th>
              </tr>
            </thead>
            <tbody>
              {dias.map((d) => (
                <tr key={d.dia} className="border-b border-border/60">
                  <td className="py-1.5 pr-3 tabular-nums">{d.dia.slice(8, 10)}/{d.dia.slice(5, 7)}/{d.dia.slice(0, 4)}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{formatarInteiro(d.visitantes)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatarInteiro(d.reservas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function GraficoDeBarras({
  titulo,
  nome,
  serie,
  classeBarra,
  rotuloPeriodo,
}: {
  titulo: string;
  nome: string;
  serie: PontoDaSerie[];
  classeBarra: string;
  rotuloPeriodo: string;
}) {
  const g = geometriaDeBarras(serie, LARGURA, ALTURA, MARGENS);
  const resumo = resumoDaSerie(serie, nome, rotuloPeriodo);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-text">{titulo}</h3>
      {/* Rótulos em HTML sobre o SVG: o texto do SVG escalaria com a tela e ficaria ilegível. */}
      <div className="relative mb-6">
        <Svg geometria={g} resumo={resumo} classeBarra={classeBarra} />
        {g.marcasY.map((m) => (
          <span
            key={`y-${m.valor}`}
            aria-hidden="true"
            className="absolute left-0 -translate-y-1/2 text-xs tabular-nums text-subtle"
            style={{ top: porcento(m.y, ALTURA) }}
          >
            {formatarInteiro(m.valor)}
          </span>
        ))}
        {g.marcasX.map((m) => (
          <span
            key={`x-${m.dia}`}
            aria-hidden="true"
            className="absolute top-full mt-1 -translate-x-1/2 text-xs text-subtle"
            style={{ left: porcento(m.x, LARGURA) }}
          >
            {m.rotulo}
          </span>
        ))}
      </div>
    </section>
  );
}

function porcento(valor: number, total: number): string {
  return `${(valor / total) * 100}%`;
}

/** Só geometria e cor: nenhum texto dentro do SVG. O aria-label resume o gráfico. */
function Svg({ geometria: g, resumo, classeBarra }: { geometria: GeometriaDeBarras; resumo: string; classeBarra: string }) {
  return (
    <svg role="img" aria-label={resumo} viewBox={`0 0 ${g.largura} ${g.altura}`} className="block h-auto w-full">
      {g.marcasY.map((m) => (
        <line key={`g-${m.valor}`} x1={0} x2={g.largura} y1={m.y} y2={m.y} className="stroke-border" strokeWidth={1} />
      ))}
      {g.barras.map((b) => (
        <rect key={b.dia} x={b.x} y={b.y} width={b.largura} height={Math.max(0, b.altura)} rx={2} className={classeBarra}>
          <title>{`${b.dia.slice(8, 10)}/${b.dia.slice(5, 7)}: ${formatarInteiro(b.valor)}`}</title>
        </rect>
      ))}
    </svg>
  );
}
