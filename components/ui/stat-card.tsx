import type { ElementType, ReactNode } from "react";

/** Cartão de número (KPI): rótulo, valor grande e, opcionalmente, variação e texto de apoio. */
export function StatCard({
  rotulo,
  valor,
  variacao,
  apoio,
  as: Tag = "div",
  destaque,
  className = "",
}: {
  rotulo: string;
  valor: ReactNode;
  /** Linha de variação (ex.: "+12% vs. período anterior"); a cor só reforça o texto. */
  variacao?: ReactNode;
  apoio?: string;
  /** Use "li" dentro de uma lista. */
  as?: ElementType;
  /** Número principal da tela: valor maior e mais respiro. */
  destaque?: boolean;
  className?: string;
}) {
  return (
    <Tag className={`min-w-0 rounded-xl border border-border bg-surface ${destaque ? "p-5" : "p-4"} ${className}`}>
      <p className="text-xs font-semibold text-muted">{rotulo}</p>
      <p className={`mt-1 font-semibold tabular-nums text-text ${destaque ? "text-3xl tracking-tight" : destaque === false ? "text-xl" : "text-2xl"}`}>{valor}</p>
      {variacao}
      {apoio && <p className="mt-2 text-xs text-subtle">{apoio}</p>}
    </Tag>
  );
}
