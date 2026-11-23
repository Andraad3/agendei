import type { ReactNode } from "react";

export type ColunaDaTabela<L> = {
  id: string;
  cabecalho: string;
  celula: (linha: L) => ReactNode;
  alinhar?: "esquerda" | "direita";
  /** A primeira coluna costuma ser o cabeçalho da linha (nome do item). */
  principal?: boolean;
};

const CELULA = "px-1.5 py-2 sm:px-2";

/**
 * Tabela de dados com legenda acessível. No celular:
 * - `rolar` (padrão): a tabela rola na horizontal dentro do próprio quadro, sem estourar a página;
 * - `empilhar`: cada linha vira um bloco "rótulo: valor". Os papéis ARIA são explícitos para a
 *   estrutura de tabela continuar visível a leitores de tela mesmo com `display: block`.
 */
export function DataTable<L>({
  legenda,
  colunas,
  linhas,
  chave,
  vazio,
  responsivo = "rolar",
}: {
  legenda: string;
  colunas: ColunaDaTabela<L>[];
  linhas: L[];
  chave: (linha: L) => string;
  vazio?: ReactNode;
  responsivo?: "rolar" | "empilhar";
}) {
  if (linhas.length === 0 && vazio) return <>{vazio}</>;
  const empilhar = responsivo === "empilhar";
  return (
    <div className={empilhar ? "" : "overflow-x-auto"}>
      <table role="table" className={`w-full text-left text-xs sm:text-sm ${empilhar ? "max-sm:block" : ""}`}>
        <caption className="sr-only">{legenda}</caption>
        <thead role="rowgroup" className={empilhar ? "max-sm:sr-only" : ""}>
          <tr role="row" className="border-b border-border text-xs text-muted">
            {colunas.map((c) => (
              <th key={c.id} role="columnheader" scope="col" className={`${CELULA} font-semibold ${c.alinhar === "direita" ? "text-right" : ""}`}>
                {c.cabecalho}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className={empilhar ? "max-sm:block" : ""}>
          {linhas.map((linha) => (
            <tr
              key={chave(linha)}
              role="row"
              className={`border-b border-border/60 ${empilhar ? "max-sm:mb-2 max-sm:block max-sm:rounded-lg max-sm:border max-sm:border-border max-sm:bg-surface max-sm:p-2" : ""}`}
            >
              {colunas.map((c) => {
                const Celula = c.principal ? "th" : "td";
                return (
                  <Celula
                    key={c.id}
                    role={c.principal ? "rowheader" : "cell"}
                    scope={c.principal ? "row" : undefined}
                    className={`${CELULA} ${c.principal ? "font-medium" : "tabular-nums"} ${c.alinhar === "direita" ? "text-right" : ""} ${
                      empilhar ? "max-sm:flex max-sm:justify-between max-sm:gap-3 max-sm:text-right" : ""
                    }`}
                  >
                    {empilhar && !c.principal && <span aria-hidden="true" className="hidden font-normal text-muted max-sm:inline">{c.cabecalho}</span>}
                    <span>{c.celula(linha)}</span>
                  </Celula>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
