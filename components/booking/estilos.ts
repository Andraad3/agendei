/** Classes compartilhadas da página de reserva. Mobile-first: alvos de toque de 56px. */
export const BOTAO_PRIMARIO =
  "inline-flex min-h-14 w-full items-center justify-center rounded-2xl bg-[var(--accent,#2563eb)] px-6 text-lg font-semibold text-white transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50";

export const BOTAO_OPCAO =
  "flex min-h-16 w-full items-center justify-between gap-3 rounded-3xl border border-zinc-200 bg-white px-4 py-3 text-left text-base shadow-sm transition active:scale-[.99] hover:border-[var(--accent,#2563eb)]";

export const BOTAO_HORARIO =
  "flex min-h-14 items-center justify-center rounded-2xl border border-zinc-200 bg-white text-base font-medium tabular-nums transition active:scale-[.97] hover:border-[var(--accent,#2563eb)]";

export const CARTAO = "rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm";

export const CAMPO_INPUT =
  "min-h-12 w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 outline-none focus:border-[var(--accent,#2563eb)] focus:ring-2 focus:ring-blue-900/10";
import type { CSSProperties } from "react";
import { ACCENT_COLORS, corDestaque, type AccentColor } from "@/lib/validation/business-profile";


export function estiloDestaque(color?: string): CSSProperties {
  const safe = ACCENT_COLORS.includes(color as AccentColor) ? (color as AccentColor) : "blue";
  return { "--accent": corDestaque(safe) } as CSSProperties;
}
