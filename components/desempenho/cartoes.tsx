import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { formatarFracao, formatarInteiro, formatarReais, sentidoDaVariacao, textoDaVariacao } from "@/lib/analytics/formato";
import { variacao, type Variacao } from "@/lib/analytics/metricas";
import type { Previsao, Totais } from "@/lib/painel/desempenho";

type Tom = "blue" | "green" | "orange" | "purple" | "red" | "teal";

const TONS: Record<Tom, string> = {
  blue: "border-blue-mid bg-blue-soft",
  green: "border-green-mid bg-green-soft",
  orange: "border-orange-mid bg-orange-soft",
  purple: "border-purple-mid bg-purple-soft",
  red: "border-red-mid bg-red-soft",
  teal: "border-teal-mid bg-teal-soft",
};

/**
 * Cartões do período. A variação vem como texto ("+12% vs. 30 dias anteriores") com seta, e a cor
 * só reforça: a informação não depende dela. Em modo escuro, o texto de alta/baixa troca de tom
 * (os tons "strong" são escuros demais sobre a superfície escura).
 */
export function Cartoes({
  atual,
  anterior,
  previsto,
  dias,
}: {
  atual: Totais;
  anterior: Totais;
  previsto: Previsao;
  dias: number;
}) {
  const cartoes: {
    titulo: string;
    valor: string;
    /** Null: o cartão não compara com o período anterior (só mostra o texto auxiliar). */
    variacao: Variacao | null;
    tom: Tom;
    /** Receita perdida: queda é boa notícia e alta é a ruim. */
    menorEhMelhor?: boolean;
    extra?: string;
  }[] = [
    {
      titulo: "Visitantes",
      valor: formatarInteiro(atual.visitantes),
      variacao: variacao(atual.visitantes, anterior.visitantes),
      tom: "blue",
      extra: "Pessoas únicas por dia, somadas no período.",
    },
    {
      titulo: "Reservas",
      valor: formatarInteiro(atual.reservas),
      variacao: variacao(atual.reservas, anterior.reservas),
      tom: "purple",
      extra: "Criadas no período, de qualquer status.",
    },
    {
      titulo: "Conversão",
      valor: formatarFracao(atual.conversao),
      variacao: variacao(atual.conversao, anterior.conversao),
      tom: "teal",
      extra: "Reservas ÷ visitantes.",
    },
    {
      titulo: "Receita realizada",
      valor: formatarReais(atual.receitaRealizada),
      variacao: variacao(atual.receitaRealizada, anterior.receitaRealizada),
      tom: "green",
      extra: "Atendimentos já feitos no período.",
    },
    {
      titulo: "Receita prevista",
      valor: formatarReais(previsto.receita),
      variacao: null,
      tom: "orange",
      extra: `Confirmadas para os próximos ${previsto.dias} dias`,
    },
    {
      titulo: "Ticket médio",
      valor: formatarReais(atual.ticketMedio),
      variacao: variacao(atual.ticketMedio, anterior.ticketMedio),
      tom: "blue",
      extra: `Realizada ÷ ${formatarInteiro(atual.qtdRealizadas)} atendimentos.`,
    },
    {
      titulo: "Receita perdida",
      valor: formatarReais(atual.receitaPerdida),
      variacao: variacao(atual.receitaPerdida, anterior.receitaPerdida),
      tom: "red",
      menorEhMelhor: true,
      extra: `${formatarInteiro(atual.qtdCancelamentos)} cancelamentos e ${formatarInteiro(atual.qtdFaltas)} faltas.`,
    },
  ];

  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Números do período">
      {cartoes.map((c) => (
        <li key={c.titulo} className={`min-w-0 rounded-xl border p-4 ${TONS[c.tom]}`}>
          <p className="text-xs font-semibold text-muted">{c.titulo}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-text">{c.valor}</p>
          {c.variacao && <Variacao variacao={c.variacao} dias={dias} menorEhMelhor={c.menorEhMelhor} />}
          {c.extra && <p className="mt-2 text-xs text-subtle">{c.extra}</p>}
        </li>
      ))}
    </ul>
  );
}

function Variacao({ variacao: v, dias, menorEhMelhor = false }: { variacao: Variacao; dias: number; menorEhMelhor?: boolean }) {
  const texto = textoDaVariacao(v, dias);
  const { Icone, classe } = estiloDaVariacao(v, menorEhMelhor);
  return (
    <p className={`mt-2 flex min-w-0 items-center gap-1 text-xs font-medium ${classe}`}>
      {Icone && <Icone size={14} aria-hidden="true" className="shrink-0" />}
      <span>
        {texto}
        {v.percentual === null && <span className="sr-only"> (sem dados no período anterior para comparar)</span>}
      </span>
    </p>
  );
}

function estiloDaVariacao(v: Variacao, menorEhMelhor: boolean): { Icone: typeof TrendingUp | null; classe: string } {
  const sentido = sentidoDaVariacao(v.direcao, menorEhMelhor);
  const bom = "text-green-strong dark:text-green-mid";
  const ruim = "text-red-strong dark:text-red-mid";
  switch (v.direcao) {
    case "alta":
      return { Icone: TrendingUp, classe: sentido === "bom" ? bom : ruim };
    case "baixa":
      return { Icone: TrendingDown, classe: sentido === "bom" ? bom : ruim };
    case "estavel":
      return { Icone: Minus, classe: "text-muted" };
    default:
      return { Icone: null, classe: "text-subtle" };
  }
}
