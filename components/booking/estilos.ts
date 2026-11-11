import type { CSSProperties } from "react";
import { ACCENT_COLORS, corDestaque, type AccentColor } from "@/lib/validation/business-profile";

/** Classes compartilhadas da página de reserva. */
export const BOTAO_PRIMARIO =
  "inline-flex min-h-14 w-full items-center justify-center rounded-2xl bg-[var(--accent,#2563eb)] px-6 text-lg font-semibold text-white transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50";

export const BOTAO_OPCAO =
  "flex min-h-16 w-full items-center justify-between gap-3 rounded-3xl border border-border bg-surface px-4 py-3 text-left text-base text-text shadow-sm transition active:scale-[.99] hover:border-[var(--accent,#2563eb)]";

export const BOTAO_HORARIO =
  "flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface text-sm font-medium tabular-nums text-text transition active:scale-[.97] hover:border-[var(--accent,#2563eb)]";

export const CARTAO = "rounded-3xl border border-border bg-surface p-5 shadow-sm";

export const CAMPO_INPUT =
  "min-h-12 w-full rounded-xl border border-border bg-surface px-4 text-base text-text outline-none focus:border-[var(--accent,#2563eb)] focus:ring-2 focus:ring-primary/10";

export function estiloDestaque(color?: string): CSSProperties {
  const safe = ACCENT_COLORS.includes(color as AccentColor) ? (color as AccentColor) : "blue";
  const neighbors: Record<AccentColor, AccentColor> = { blue: "purple", green: "teal", purple: "blue", orange: "pink", pink: "orange", teal: "green" };
  return { "--accent": corDestaque(safe), "--accent-neighbor": corDestaque(neighbors[safe]) } as CSSProperties;
}
