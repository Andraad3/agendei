import { DataTable, type ColunaDaTabela } from "@/components/ui";
import { formatarInteiro, formatarReais } from "@/lib/analytics/formato";
import type { LinhaDoProfissional, LinhaDoServico } from "@/lib/painel/desempenho";

function Inativo() {
  return <span className="ml-2 text-xs font-normal text-subtle">(inativo)</span>;
}

const COLUNAS_SERVICOS: ColunaDaTabela<LinhaDoServico>[] = [
  { id: "servico", cabecalho: "Serviço", principal: true, celula: (s) => <>{s.nome}{!s.ativo && <Inativo />}</> },
  { id: "cliques", cabecalho: "Cliques", alinhar: "direita", celula: (s) => formatarInteiro(s.cliques) },
  { id: "reservas", cabecalho: "Reservas", alinhar: "direita", celula: (s) => formatarInteiro(s.reservas) },
  { id: "receita", cabecalho: "Receita realizada", alinhar: "direita", celula: (s) => formatarReais(s.receitaRealizada) },
];

const COLUNAS_PROFISSIONAIS: ColunaDaTabela<LinhaDoProfissional>[] = [
  { id: "profissional", cabecalho: "Profissional", principal: true, celula: (p) => <>{p.nome}{!p.ativo && <Inativo />}</> },
  { id: "reservas", cabecalho: "Reservas", alinhar: "direita", celula: (p) => formatarInteiro(p.reservas) },
  { id: "receita", cabecalho: "Receita realizada", alinhar: "direita", celula: (p) => formatarReais(p.receitaRealizada) },
  { id: "faltas", cabecalho: "Faltas", alinhar: "direita", celula: (p) => formatarInteiro(p.faltas) },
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
