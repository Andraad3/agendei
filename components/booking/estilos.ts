import type { CSSProperties } from "react";
import { ACCENT_COLORS, corDestaque, type AccentColor } from "@/lib/validation/business-profile";

/** Classes compartilhadas da página de reserva. */
export const BOTAO_PRIMARIO =
  "inline-flex min-h-14 w-full items-center justify-center rounded-2xl bg-[var(--accent,#2563eb)] px-6 text-lg font-semibold text-white transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50";

export const BOTAO_OPCAO =
  "flex min-h-16 w-full items-center justify-between gap-3 rounded-3xl border border-border bg-surface px-4 py-3 text-left text-base text-text shadow-sm transition active:scale-[.99] hover:border-[var(--accent,#2563eb)]";

/**
 * Botões em pílula da página pública (E4): links de contato e serviço. Superfície clara e opaca,
 * então o texto escuro fica legível mesmo sobre o banner (o texto nunca vai direto na foto).
 */
export const BOTAO_PILULA =
  "flex min-h-14 w-full items-center gap-3 rounded-full border border-white/60 bg-white/92 px-5 text-base font-semibold text-zinc-900 shadow-md backdrop-blur-sm motion-safe:transition motion-safe:active:scale-[.99] hover:bg-white";

export const BOTAO_SERVICO =
  "flex min-h-16 w-full items-center justify-between gap-3 rounded-full border border-white/60 bg-white/92 py-2 pl-2 pr-3 text-left text-base text-zinc-900 shadow-md backdrop-blur-sm motion-safe:transition motion-safe:active:scale-[.99] hover:bg-white";

export const BOTAO_COMPARTILHAR =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-white/60 bg-white/92 px-4 text-sm font-semibold text-zinc-900 shadow-md backdrop-blur-sm motion-safe:transition hover:bg-white";

export const BOTAO_HORARIO =
  "flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface text-sm font-medium tabular-nums text-text transition active:scale-[.97] hover:border-[var(--accent,#2563eb)]";

export const CARTAO = "rounded-3xl border border-border bg-surface p-5 shadow-sm";

export const CAMPO_INPUT =
  "min-h-12 w-full rounded-xl border border-border bg-surface px-4 text-base text-text outline-none focus:border-[var(--accent,#2563eb)] focus:ring-2 focus:ring-primary/10";

export const ACCENT_NEIGHBORS: Record<AccentColor, AccentColor> = {
  blue: "purple", green: "teal", orange: "pink", purple: "pink", pink: "orange", teal: "blue",
};

export function accentNeighbor(color: string): AccentColor {
  const safe = ACCENT_COLORS.includes(color as AccentColor) ? (color as AccentColor) : "blue";
  return ACCENT_NEIGHBORS[safe];
}

export function estiloDestaque(color?: string): CSSProperties {
  const safe = ACCENT_COLORS.includes(color as AccentColor) ? (color as AccentColor) : "blue";
  return { "--accent": corDestaque(safe), "--accent-neighbor": corDestaque(accentNeighbor(safe)) } as CSSProperties;
}
