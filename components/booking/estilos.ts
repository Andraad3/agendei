import type { CSSProperties } from "react";
import { estiloDoTema } from "@/lib/tema/negocio";

/** Classes compartilhadas da página de reserva. */
export const BOTAO_PRIMARIO =
  "inline-flex min-h-14 w-full items-center justify-center rounded-2xl border border-ticket-tinta bg-ticket px-6 text-lg font-semibold text-ticket-tinta transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50";

export const BOTAO_OPCAO =
  "flex min-h-16 w-full items-center justify-between gap-3 rounded-3xl border border-border bg-surface px-4 py-3 text-left text-base text-text shadow-sm transition active:scale-[.99] hover:border-[var(--accent)]";

/**
 * Botões em pílula da página pública (E4): links de contato e serviço. Superfície do tema, quase opaca,
 * então o texto fica legível mesmo sobre o banner (o texto nunca vai direto na foto).
 */
export const BOTAO_PILULA =
  "flex min-h-14 w-full items-center gap-3 rounded-full border border-border bg-surface/95 px-5 text-base font-semibold text-text shadow-md backdrop-blur-sm motion-safe:transition motion-safe:active:scale-[.99] hover:bg-hover";

export const BOTAO_SERVICO =
  "flex min-h-16 w-full items-center justify-between gap-3 rounded-full border border-border bg-surface/95 py-2 pl-2 pr-3 text-left text-base text-text shadow-md backdrop-blur-sm motion-safe:transition motion-safe:active:scale-[.99] hover:bg-hover";

export const BOTAO_COMPARTILHAR =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface/95 px-4 text-sm font-semibold text-text shadow-md backdrop-blur-sm motion-safe:transition hover:bg-hover";

export const BOTAO_HORARIO =
  "flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface text-sm font-medium tabular-nums text-text transition active:scale-[.97] hover:border-[var(--accent)]";

export const CARTAO = "rounded-3xl border border-border bg-surface p-5 shadow-sm";

export const CAMPO_INPUT =
  "min-h-12 w-full rounded-xl border border-border bg-surface px-4 text-base text-text outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20";

/** Variáveis do tema Bilhete do negócio (`--accent`, `--negocio-fundo`...). */
export function estiloDestaque(color?: string): CSSProperties {
  return estiloDoTema(color);
}
