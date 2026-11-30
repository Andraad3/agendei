import { DataTable, type ColunaDaTabela } from "@/components/ui";
import { formatarInteiro, formatarReais } from "@/lib/analytics/formato";
import type { LinhaDoProfissional, LinhaDoServico } from "@/lib/painel/desempenho";

function Inativo() {
  return <span className="ml-2 text-xs font-normal text-subtle">(inativo)</span>;
}

const COLUNAS_SERVICOS: ColunaDaTabela<LinhaDoServico>[] = [
  { id: "servico", cabecalho: "Serviço", principal: true, celula: (s) => <>{s.nome}{!s.ativo && <Inativo />}</> },
  { id: "cliques", cabecalho: "Cliques", alinhar: "direita", celula: (s) => <span className="text-muted">{formatarInteiro(s.cliques)}</span> },
  { id: "reservas", cabecalho: "Reservas", alinhar: "direita", celula: (s) => <span className="text-muted">{formatarInteiro(s.reservas)}</span> },
  { id: "receita", cabecalho: "Receita", alinhar: "direita", celula: (s) => <span className="whitespace-nowrap font-semibold text-text">{formatarReais(s.receitaRealizada)}</span> },
];

const COLUNAS_PROFISSIONAIS: ColunaDaTabela<LinhaDoProfissional>[] = [
  { id: "profissional", cabecalho: "Profissional", principal: true, celula: (p) => <>{p.nome}{!p.ativo && <Inativo />}</> },
  { id: "reservas", cabecalho: "Reservas", alinhar: "direita", celula: (p) => <span className="text-muted">{formatarInteiro(p.reservas)}</span> },
  { id: "receita", cabecalho: "Receita", alinhar: "direita", celula: (p) => <span className="whitespace-nowrap font-semibold text-text">{formatarReais(p.receitaRealizada)}</span> },
  { id: "faltas", cabecalho: "Faltas", alinhar: "direita", celula: (p) => <span className="text-muted">{formatarInteiro(p.faltas)}</span> },
];

/** Serviços, ordenados por receita realizada (a ordem vem da consulta). */
export function TabelaServicos({ servicos }: { servicos: LinhaDoServico[] }) {
  return (
    <DataTable
      legenda="Serviços com cliques, reservas e receita realizada no período"
      colunas={COLUNAS_SERVICOS}
      linhas={servicos}
      chave={(s) => s.id}
      vazio={<p className="text-sm text-muted">Nenhum serviço com movimento neste período.</p>}
    />
  );
}

/** Profissionais: reservas do período (sem canceladas), receita realizada e faltas. */
export function TabelaProfissionais({ profissionais }: { profissionais: LinhaDoProfissional[] }) {
  return (
    <DataTable
      legenda="Profissionais com reservas, receita realizada e faltas no período"
      colunas={COLUNAS_PROFISSIONAIS}
      linhas={profissionais}
      chave={(p) => p.id}
      vazio={<p className="text-sm text-muted">Nenhum profissional cadastrado.</p>}
    />
  );
}
