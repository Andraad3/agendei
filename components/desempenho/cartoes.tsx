import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { formatarFracao, formatarInteiro, formatarReais, sentidoDaVariacao, textoDaVariacao } from "@/lib/analytics/formato";
import { variacao, type Variacao } from "@/lib/analytics/metricas";
import type { Previsao, Totais } from "@/lib/painel/desempenho";
import { StatCard, TONS } from "@/components/ui";

/**
 * Cartões do período. A variação vem como texto ("+12% vs. 30 dias anteriores") com seta, e a cor
 * só reforça: a informação não depende dela.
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
    /** Receita perdida: queda é boa notícia e alta é a ruim. */
    menorEhMelhor?: boolean;
    extra?: string;
    destaque?: boolean;
  }[] = [
    {
      titulo: "Receita realizada",
      valor: formatarReais(atual.receitaRealizada),
      variacao: variacao(atual.receitaRealizada, anterior.receitaRealizada),
      extra: "Atendimentos já feitos no período.",
      destaque: true,
    },
    {
      titulo: "Reservas",
      valor: formatarInteiro(atual.reservas),
      variacao: variacao(atual.reservas, anterior.reservas),
      extra: "Criadas no período, de qualquer status.",
      destaque: true,
    },
    {
      titulo: "Conversão",
      valor: formatarFracao(atual.conversao),
      variacao: variacao(atual.conversao, anterior.conversao),
      extra: "Reservas ÷ visitantes.",
      destaque: true,
    },
    {
      titulo: "Visitantes",
      valor: formatarInteiro(atual.visitantes),
      variacao: variacao(atual.visitantes, anterior.visitantes),
      extra: "Pessoas únicas por dia, somadas no período.",
    },
    {
      titulo: "Receita prevista",
      valor: formatarReais(previsto.receita),
      variacao: null,
      extra: `Confirmadas para os próximos ${previsto.dias} dias`,
    },
    {
      titulo: "Ticket médio",
      valor: formatarReais(atual.ticketMedio),
      variacao: variacao(atual.ticketMedio, anterior.ticketMedio),
      extra: `Realizada ÷ ${formatarInteiro(atual.qtdRealizadas)} atendimentos.`,
    },
    {
      titulo: "Receita perdida",
      valor: formatarReais(atual.receitaPerdida),
      variacao: variacao(atual.receitaPerdida, anterior.receitaPerdida),
      menorEhMelhor: true,
      extra: `${formatarInteiro(atual.qtdCancelamentos)} cancelamentos e ${formatarInteiro(atual.qtdFaltas)} faltas.`,
    },
  ];

  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-12" aria-label="Números do período">
      {cartoes.map((c) => (
        <StatCard
          key={c.titulo}
          as="li"
          destaque={Boolean(c.destaque)}
          className={c.destaque ? "first:col-span-2 lg:col-span-4 lg:first:col-span-4" : "lg:col-span-3"}
          rotulo={c.titulo}
          valor={c.valor}
          variacao={c.variacao && <Variacao variacao={c.variacao} dias={dias} menorEhMelhor={c.menorEhMelhor} />}
          apoio={c.extra}
        />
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
  const bom = TONS.success.texto;
  const ruim = TONS.danger.texto;
  switch (v.direcao) {
    case "alta":
      return { Icone: TrendingUp, classe: sentido === "bom" ? bom : ruim };
    case "baixa":
      return { Icone: TrendingDown, classe: sentido === "bom" ? bom : ruim };
    case "estavel":
      return { Icone: Minus, classe: TONS.neutral.texto };
    default:
      return { Icone: null, classe: "text-subtle" };
  }
}
