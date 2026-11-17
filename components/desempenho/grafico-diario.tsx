import { geometriaDoGrafico, resumoDoGrafico, type GeometriaDoGrafico, type PontoDoDia } from "@/lib/analytics/grafico";
import { formatarInteiro } from "@/lib/analytics/formato";

const MOBILE = { largura: 360, altura: 220 };
const DESKTOP = { largura: 960, altura: 260 };

/**
 * Gráfico diário em SVG, sem biblioteca. Duas versões com a mesma geometria (uma para celular,
 * outra para telas maiores) para o texto dos eixos não encolher demais: só uma aparece por vez, e
 * a oculta sai da árvore de acessibilidade (display: none). A tabela logo abaixo traz os números.
 */
export function GraficoDiario({ dias, rotuloPeriodo }: { dias: PontoDoDia[]; rotuloPeriodo: string }) {
  const resumo = resumoDoGrafico(dias, rotuloPeriodo);
  const mobile = geometriaDoGrafico(dias, MOBILE.largura, MOBILE.altura, { topo: 18, direita: 18, base: 26, esquerda: 30 });
  const desktop = geometriaDoGrafico(dias, DESKTOP.largura, DESKTOP.altura);

  return (
    <figure className="flex flex-col gap-3">
      <Legenda />
      <Svg geometria={mobile} resumo={resumo} classe="block sm:hidden" />
      <Svg geometria={desktop} resumo={resumo} classe="hidden sm:block" />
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
    </figure>
  );
}

function Legenda() {
  return (
    <figcaption className="flex flex-wrap items-center gap-4 text-xs text-muted">
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm bg-blue-mid" aria-hidden="true" />
        Visitantes (barras)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-4 bg-green-mid" aria-hidden="true" />
        Reservas (linha)
      </span>
    </figcaption>
  );
}

function Svg({ geometria: g, resumo, classe }: { geometria: GeometriaDoGrafico; resumo: string; classe: string }) {
  return (
    <svg
      role="img"
      aria-label={resumo}
      viewBox={`0 0 ${g.largura} ${g.altura}`}
      className={`h-auto w-full ${classe}`}
      preserveAspectRatio="xMidYMid meet"
    >
      {g.marcasY.map((m) => (
        <g key={`y-${m.valor}`}>
          <line x1={0} x2={g.largura} y1={m.y} y2={m.y} className="stroke-border" strokeWidth={1} />
          <text x={0} y={m.y - 4} className="fill-subtle text-[12px]">
            {formatarInteiro(m.valor)}
          </text>
        </g>
      ))}
      {g.barras.map((b) => (
        <rect key={b.dia} x={b.x} y={b.y} width={b.largura} height={Math.max(0, b.altura)} rx={2} className="fill-blue-mid">
          <title>{`${b.dia.slice(8, 10)}/${b.dia.slice(5, 7)}: ${formatarInteiro(b.valor)} visitantes`}</title>
        </rect>
      ))}
      {g.caminhoReservas && <path d={g.caminhoReservas} fill="none" strokeWidth={2} className="stroke-green-mid" />}
      {g.pontos.map((p) => (
        <circle key={`p-${p.dia}`} cx={p.x} cy={p.y} r={3} className="fill-green-mid">
          <title>{`${p.dia.slice(8, 10)}/${p.dia.slice(5, 7)}: ${formatarInteiro(p.valor)} reservas`}</title>
        </circle>
      ))}
      {g.marcasX.map((m) => (
        <text key={`x-${m.dia}`} x={m.x} y={g.altura - 6} textAnchor="middle" className="fill-subtle text-[12px]">
          {m.rotulo}
        </text>
      ))}
    </svg>
  );
}
