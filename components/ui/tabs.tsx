"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type Aba = { id: string; rotulo: string; conteudo: ReactNode; desabilitada?: boolean };

/**
 * Abas com o padrão WAI-ARIA: setas, Home e End movem e ativam; só a aba ativa entra na ordem do
 * Tab. Todos os painéis ficam no DOM (os inativos com `hidden`), então o estado de cada um se mantém.
 */
export function Tabs({
  abas,
  valor,
  valorInicial,
  aoMudar,
  rotulo,
}: {
  abas: Aba[];
  valor?: string;
  valorInicial?: string;
  aoMudar?: (id: string) => void;
  /** Nome da lista de abas para leitores de tela. */
  rotulo: string;
}) {
  const base = useId();
  const [interno, setInterno] = useState(valorInicial ?? abas.find((a) => !a.desabilitada)?.id ?? "");
  const ativa = valor ?? interno;
  const lista = useRef<HTMLDivElement>(null);

  function escolher(id: string) {
    if (valor === undefined) setInterno(id);
    aoMudar?.(id);
  }

  function aoTeclar(e: KeyboardEvent<HTMLDivElement>) {
    const habilitadas = abas.filter((a) => !a.desabilitada);
    const atual = habilitadas.findIndex((a) => a.id === ativa);
    let destino = -1;
    if (e.key === "ArrowRight") destino = (atual + 1) % habilitadas.length;
    else if (e.key === "ArrowLeft") destino = (atual - 1 + habilitadas.length) % habilitadas.length;
    else if (e.key === "Home") destino = 0;
    else if (e.key === "End") destino = habilitadas.length - 1;
    if (destino < 0) return;
    e.preventDefault();
    const id = habilitadas[destino].id;
    escolher(id);
    lista.current?.querySelector<HTMLElement>(`[data-aba="${id}"]`)?.focus();
  }

  return (
    <div>
      <div
        ref={lista}
        role="tablist"
        aria-label={rotulo}
        onKeyDown={aoTeclar}
        className="-mx-4 flex gap-1 overflow-x-auto border-b border-border px-4 sm:mx-0 sm:px-0"
      >
        {abas.map((aba) => {
          const selecionada = aba.id === ativa;
          return (
            <button
              key={aba.id}
              type="button"
              role="tab"
              id={`${base}-aba-${aba.id}`}
              data-aba={aba.id}
              aria-selected={selecionada}
              aria-controls={`${base}-painel-${aba.id}`}
              tabIndex={selecionada ? 0 : -1}
              disabled={aba.desabilitada}
              onClick={() => escolher(aba.id)}
              className={`-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm font-medium transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10 ${
                selecionada ? "border-primary text-text" : "border-transparent text-muted hover:bg-hover hover:text-text"
              }`}
            >
              {aba.rotulo}
            </button>
          );
        })}
      </div>
      {abas.map((aba) => (
        <div
          key={aba.id}
          role="tabpanel"
          id={`${base}-painel-${aba.id}`}
          aria-labelledby={`${base}-aba-${aba.id}`}
          hidden={aba.id !== ativa}
          tabIndex={0}
          className="pt-4"
        >
          {aba.conteudo}
        </div>
      ))}
    </div>
  );
}
