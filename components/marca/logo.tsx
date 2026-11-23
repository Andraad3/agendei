import { useId } from "react";

const CONTORNO = "M4 0h42a4 4 0 0 1 4 4v9a5 5 0 0 0 0 10v9a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4v-9a5 5 0 0 0 0-10V4a4 4 0 0 1 4-4Z";

/** Bilhete com picote e visto, vazados: funciona em uma cor, sobre qualquer fundo. */
function Simbolo({ altura }: { altura: number }) {
  const mascara = useId();
  return (
    <svg width={(altura * 50) / 36} height={altura} viewBox="0 0 50 36" aria-hidden="true" focusable="false" className="shrink-0">
      <mask id={mascara}>
        <path fill="#fff" d={CONTORNO} />
        <path stroke="#000" strokeWidth="2.6" strokeDasharray="3.5 3.5" d="M35 3v30" />
        <path fill="none" stroke="#000" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" d="m11 18 6 6 10-12" />
      </mask>
      <rect width="50" height="36" fill="currentColor" mask={`url(#${mascara})`} />
    </svg>
  );
}

/**
 * Marca do Agendei. `variante="simbolo"` só o bilhete; `"completo"` com o nome. A cor vem de
 * `currentColor`. Use `decorativo` quando o texto ao lado (ou o link) já disser "Agendei".
 */
export function Logo({
  variante = "completo",
  altura = 24,
  decorativo = false,
  className = "",
}: {
  variante?: "simbolo" | "completo";
  altura?: number;
  decorativo?: boolean;
  className?: string;
}) {
  const acessibilidade = decorativo ? { "aria-hidden": true } : { role: "img", "aria-label": "Agendei" };
  return (
    <span {...acessibilidade} className={`inline-flex items-center gap-[0.3em] font-display font-black leading-none ${className}`} style={{ fontSize: altura * 1.05 }}>
      <Simbolo altura={altura} />
      {variante === "completo" && <span aria-hidden="true">agendei</span>}
    </span>
  );
}
