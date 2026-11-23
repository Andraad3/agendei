"use client";

import { cloneElement, useId, useState, type ReactElement } from "react";

/**
 * Dica curta para um controle (ex.: botão só com ícone). Aparece no hover e no foco, some com Esc
 * e continua aberta enquanto o ponteiro estiver sobre ela. Não é o único lugar de uma informação
 * essencial: no toque não há hover.
 */
export function Tooltip({
  texto,
  children,
  lado = "top",
}: {
  texto: string;
  children: ReactElement<{ "aria-describedby"?: string }>;
  lado?: "top" | "bottom";
}) {
  const id = useId();
  const [aberta, setAberta] = useState(false);
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setAberta(true)}
      onMouseLeave={() => setAberta(false)}
      onFocus={() => setAberta(true)}
      onBlur={() => setAberta(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setAberta(false);
      }}
    >
      {cloneElement(children, { "aria-describedby": id })}
      <span
        role="tooltip"
        id={id}
        className={`pointer-events-auto absolute left-1/2 z-(--z-sticky) w-max max-w-64 -translate-x-1/2 rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-contrast shadow-md transition-opacity duration-(--duracao-rapida) motion-reduce:transition-none ${
          lado === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5"
        } ${aberta ? "visible opacity-100" : "invisible opacity-0"}`}
      >
        {texto}
      </span>
    </span>
  );
}
