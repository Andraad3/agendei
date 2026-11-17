import { formatarInteiro, formatarReais } from "@/lib/analytics/formato";
import type { LinhaDoProfissional, LinhaDoServico } from "@/lib/painel/desempenho";

const CELULA = "px-1.5 py-2 sm:px-2";

/** Serviços, ordenados por receita realizada (a ordem vem da consulta). */
export function TabelaServicos({ servicos }: { servicos: LinhaDoServico[] }) {
  if (servicos.length === 0) {
    return <p className="text-sm text-muted">Nenhum serviço com movimento neste período.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs sm:text-sm">
        <caption className="sr-only">Serviços com cliques, reservas e receita realizada no período</caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th scope="col" className={`${CELULA} font-semibold`}>Serviço</th>
            <th scope="col" className={`${CELULA} text-right font-semibold`}>Cliques</th>
            <th scope="col" className={`${CELULA} text-right font-semibold`}>Reservas</th>
            <th scope="col" className={`${CELULA} text-right font-semibold`}>Receita realizada</th>
          </tr>
        </thead>
        <tbody>
          {servicos.map((s) => (
            <tr key={s.id} className="border-b border-border/60">
              <th scope="row" className={`${CELULA} font-medium`}>
                {s.nome}
                {!s.ativo && <span className="ml-2 text-xs font-normal text-subtle">(inativo)</span>}
              </th>
              <td className={`${CELULA} text-right tabular-nums`}>{formatarInteiro(s.cliques)}</td>
              <td className={`${CELULA} text-right tabular-nums`}>{formatarInteiro(s.reservas)}</td>
              <td className={`${CELULA} text-right tabular-nums`}>{formatarReais(s.receitaRealizada)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Profissionais: reservas do período (sem canceladas), receita realizada e faltas. */
export function TabelaProfissionais({ profissionais }: { profissionais: LinhaDoProfissional[] }) {
  if (profissionais.length === 0) {
    return <p className="text-sm text-muted">Nenhum profissional cadastrado.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs sm:text-sm">
        <caption className="sr-only">Profissionais com reservas, receita realizada e faltas no período</caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th scope="col" className={`${CELULA} font-semibold`}>Profissional</th>
            <th scope="col" className={`${CELULA} text-right font-semibold`}>Reservas</th>
            <th scope="col" className={`${CELULA} text-right font-semibold`}>Receita realizada</th>
            <th scope="col" className={`${CELULA} text-right font-semibold`}>Faltas</th>
          </tr>
        </thead>
        <tbody>
          {profissionais.map((p) => (
            <tr key={p.id} className="border-b border-border/60">
              <th scope="row" className={`${CELULA} font-medium`}>
                {p.nome}
                {!p.ativo && <span className="ml-2 text-xs font-normal text-subtle">(inativo)</span>}
              </th>
              <td className={`${CELULA} text-right tabular-nums`}>{formatarInteiro(p.reservas)}</td>
              <td className={`${CELULA} text-right tabular-nums`}>{formatarReais(p.receitaRealizada)}</td>
              <td className={`${CELULA} text-right tabular-nums`}>{formatarInteiro(p.faltas)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
