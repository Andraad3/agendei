import Link from "next/link";
import { PERIODOS, type Periodo } from "@/lib/analytics/periodo";

/** Seletor de período (7, 30 ou 90 dias). Links, para a URL dizer o período e o botão voltar funcionar. */
export function SeletorPeriodo({ periodo }: { periodo: Periodo }) {
  return (
    <nav aria-label="Período" className="flex items-center gap-2">
      <ul className="flex rounded-sm border border-border bg-surface p-0.5 text-sm">
        {PERIODOS.map((dias) => {
          const ativo = dias === periodo;
          return (
            <li key={dias}>
              <Link
                href={`/painel/desempenho?periodo=${dias}`}
                aria-current={ativo ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-sm px-3 sm:min-h-8 ${
                  ativo ? "bg-selected font-semibold text-primary" : "text-muted hover:bg-hover"
                }`}
              >
                {dias} dias
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
