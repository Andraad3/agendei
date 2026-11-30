"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { geometriaDeBarras, resumoDaSerie, rotuloDaData, type GeometriaDeBarras, type PontoDaSerie } from "@/lib/analytics/grafico";
import { formatarInteiro } from "@/lib/analytics/formato";
import type { DiaDoDesempenho } from "@/lib/painel/desempenho";

/** Tamanho do viewBox de cada gráfico. O SVG escala com a tela; os rótulos não (ver abaixo). */
const LARGURA = 600;
const ALTURA = 108;
/** Margem da esquerda do viewBox, onde cabem os rótulos do eixo Y (escala com a largura do gráfico). */
const MARGENS = { topo: 8, direita: 8, base: 6, esquerda: 32 };

/**
 * Visitantes e reservas por dia: dois gráficos de barras empilhados, cada um com a própria escala,
 * sobre o mesmo eixo de datas. A tabela logo abaixo traz as duas colunas.
 */
export function GraficoDiario({ dias, rotuloPeriodo }: { dias: DiaDoDesempenho[]; rotuloPeriodo: string }) {
  const visitantes = dias.map((d): PontoDaSerie => ({ dia: d.dia, valor: d.visitantes }));
  const reservas = dias.map((d): PontoDaSerie => ({ dia: d.dia, valor: d.reservas }));

  return (
    <div className="flex flex-col gap-5">
      <GraficoDeBarras
        titulo="Visitantes por dia"
        nome="Visitantes"
        serie={visitantes}
        unidade="visitantes"
        rotuloPeriodo={rotuloPeriodo}
      />
      <GraficoDeBarras
        titulo="Reservas por dia"
        nome="Reservas"
        exibirDatas
        serie={reservas}
        unidade="reservas"
        rotuloPeriodo={rotuloPeriodo}
      />

      <details className="rounded-md border border-border bg-surface p-3 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium text-primary sm:min-h-0">Ver como tabela</summary>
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
  unidade,
  serie,
  rotuloPeriodo,
  exibirDatas = false,
}: {
  titulo: string;
  nome: string;
  unidade: string;
  serie: PontoDaSerie[];
  rotuloPeriodo: string;
  exibirDatas?: boolean;
}) {
  const g = geometriaDeBarras(serie, LARGURA, ALTURA, MARGENS);
  const resumo = resumoDaSerie(serie, nome, rotuloPeriodo);
  const [ativo, setAtivo] = useState<number | null>(null);
  const idTitulo = useId();
  const n = serie.length;
  const barraAtiva = ativo === null ? null : g.barras[ativo];
  const area = LARGURA - MARGENS.esquerda - MARGENS.direita;

  /** Barra sob o ponteiro: a posição horizontal dentro da área de barras vira índice. */
  function indiceDoPonteiro(e: PointerEvent<HTMLDivElement>): number {
    const caixa = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - caixa.left) / caixa.width) * LARGURA - MARGENS.esquerda;
    return Math.min(n - 1, Math.max(0, Math.floor((x / area) * n)));
  }

  function aoTeclar(e: KeyboardEvent<HTMLDivElement>) {
    if (n === 0) return;
    const atual = ativo ?? (e.key === "ArrowLeft" ? n : -1);
    let proximo: number | null = null;
    if (e.key === "ArrowRight") proximo = Math.min(n - 1, atual + 1);
    else if (e.key === "ArrowLeft") proximo = Math.max(0, atual - 1);
    else if (e.key === "Home") proximo = 0;
    else if (e.key === "End") proximo = n - 1;
    else if (e.key === "Escape") {
      setAtivo(null);
      return;
    }
    if (proximo !== null) {
      e.preventDefault();
      setAtivo(proximo);
    }
  }

  const ponto = ativo === null ? null : serie[ativo];
  const textoAtivo = ponto ? `${rotuloDaData(ponto.dia)}: ${formatarInteiro(ponto.valor)} ${unidade}` : "";
  // A dica fica sobre a barra, mas não sai do quadro nas pontas.
  const esquerdaDaDica = barraAtiva ? ((barraAtiva.x + barraAtiva.largura / 2) / LARGURA) * 100 : 0;

  return (
    <section className="flex flex-col gap-2" aria-labelledby={idTitulo}>
      <h3 id={idTitulo} className="text-sm font-semibold text-text">{titulo}</h3>
      {/* Rótulos em HTML sobre o SVG: o texto do SVG escalaria com a tela e ficaria ilegível. */}
      <div
        className={`relative touch-pan-y rounded-sm outline-offset-4 focus-visible:outline-2 focus-visible:outline-primary ${exibirDatas ? "mb-6" : ""}`}
        tabIndex={0}
        role="group"
        aria-label={`${resumo} Use as setas para ver cada dia.`}
        onKeyDown={aoTeclar}
        onBlur={() => setAtivo(null)}
        onPointerMove={(e) => n > 0 && setAtivo(indiceDoPonteiro(e))}
        onPointerDown={(e) => n > 0 && setAtivo(indiceDoPonteiro(e))}
        onPointerCancel={() => setAtivo(null)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setAtivo(null)}
      >
        <Svg geometria={g} ativo={ativo} />
        {/* Só o máximo e o zero: eixo enxuto. */}
        {[g.marcasY[0], g.marcasY[2]].map((m) => (
          <span
            key={`y-${m.valor}`}
            aria-hidden="true"
            className="absolute left-0 -translate-y-1/2 text-xs tabular-nums text-subtle"
            style={{ top: porcento(m.y, ALTURA) }}
          >
            {formatarInteiro(m.valor)}
          </span>
        ))}
        {exibirDatas && g.marcasX.map((m) => (
          <span
            key={`x-${m.dia}`}
            aria-hidden="true"
            className="absolute top-full mt-1 -translate-x-1/2 text-xs text-subtle"
            style={{ left: `clamp(1rem, ${porcento(m.x, LARGURA)}, calc(100% - 1rem))` }}
          >
            {m.rotulo}
          </span>
        ))}
        {barraAtiva && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-primary px-2 py-1 text-xs font-medium tabular-nums text-primary-contrast shadow-md"
            style={{ left: `clamp(5.5rem, ${esquerdaDaDica}%, calc(100% - 5.5rem))`, top: `calc(${porcento(Math.max(barraAtiva.y, 24), ALTURA)} - 4px)` }}
          >
            {textoAtivo}
          </span>
        )}
        <span role="status" className="sr-only">{textoAtivo}</span>
      </div>
    </section>
  );
}

function porcento(valor: number, total: number): string {
  return `${(valor / total) * 100}%`;
}

/** Só geometria e cor de marca: nenhum texto dentro do SVG. O resumo fica no grupo que o envolve. */
function Svg({ geometria: g, ativo }: { geometria: GeometriaDeBarras; ativo: number | null }) {
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${g.largura} ${g.altura}`} className="block h-auto w-full">
      {[g.marcasY[1], g.marcasY[2]].map((m) => (
        <line key={`g-${m.valor}`} x1={MARGENS.esquerda} x2={g.largura} y1={m.y} y2={m.y} className="stroke-border" strokeWidth={1} strokeDasharray="3 4" />
      ))}
      <line x1={MARGENS.esquerda} x2={g.largura} y1={g.marcasY[0].y} y2={g.marcasY[0].y} className="stroke-border-forte" strokeWidth={1} />
      {g.barras.map((b, i) => (
        <rect
          key={b.dia}
          x={b.x}
          y={b.y}
          width={b.largura}
          height={Math.max(0, b.altura)}
          rx={2}
          className="fill-marca"
          opacity={ativo === null || ativo === i ? 1 : 0.45}
        />
      ))}
    </svg>
  );
}
