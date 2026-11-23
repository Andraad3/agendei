import type { ElementType, ReactNode } from "react";

/** Cartão de número (KPI): rótulo, valor grande e, opcionalmente, variação e texto de apoio. */
export function StatCard({
  rotulo,
  valor,
  variacao,
  apoio,
  as: Tag = "div",
}: {
  rotulo: string;
  valor: ReactNode;
  /** Linha de variação (ex.: "+12% vs. período anterior"); a cor só reforça o texto. */
  variacao?: ReactNode;
  apoio?: string;
  /** Use "li" dentro de uma lista. */
  as?: ElementType;
}) {
  return (
    <Tag className="min-w-0 rounded-xl border border-border bg-surface p-4">
      <p className="text-xs font-semibold text-muted">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-text">{valor}</p>
      {variacao}
      {apoio && <p className="mt-2 text-xs text-subtle">{apoio}</p>}
    </Tag>
  );
}
