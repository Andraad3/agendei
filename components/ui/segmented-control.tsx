"use client";

import { useId, useState } from "react";

export type OpcaoSegmentada = { valor: string; rotulo: string; desabilitada?: boolean };

/**
 * Escolha de uma opção entre poucas (ex.: 7 / 30 / 90 dias). São radios nativos: o grupo tem
 * setas, um só tab stop e funciona dentro de formulários (`name`).
 */
export function SegmentedControl({
  opcoes,
  valor,
  valorInicial,
  aoMudar,
  name,
  rotulo,
}: {
  opcoes: OpcaoSegmentada[];
  valor?: string;
  valorInicial?: string;
  aoMudar?: (valor: string) => void;
  name?: string;
  /** Nome do grupo para leitores de tela. */
  rotulo: string;
}) {
  const idGrupo = useId();
  const [interno, setInterno] = useState(valorInicial ?? opcoes[0]?.valor ?? "");
  const atual = valor ?? interno;
  return (
    <div role="radiogroup" aria-label={rotulo} className="inline-flex max-w-full overflow-x-auto rounded-lg border border-border bg-hover p-0.5">
      {opcoes.map((o) => (
        <label
          key={o.valor}
          className="inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap rounded-md px-3 text-sm font-medium text-muted transition-colors has-[:checked]:bg-surface has-[:checked]:text-text has-[:checked]:shadow-xs has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--cor-foco)] motion-reduce:transition-none sm:min-h-8"
        >
          <input
            type="radio"
            name={name ?? idGrupo}
            value={o.valor}
            checked={atual === o.valor}
            disabled={o.desabilitada}
            onChange={() => {
              if (valor === undefined) setInterno(o.valor);
              aoMudar?.(o.valor);
            }}
            className="sr-only"
          />
          {o.rotulo}
        </label>
      ))}
    </div>
  );
}
