import type { CSSProperties } from "react";
import { estiloDoTema } from "@/lib/tema/negocio";

/** Cartão da página pública. Botões e campos vêm do kit (`components/ui`). */
export const CARTAO = "rounded-3xl border border-border bg-surface p-5 shadow-sm";

/** Variáveis do tema Bilhete do negócio (`--accent`, `--negocio-fundo`...). */
export function estiloDestaque(color?: string): CSSProperties {
  return estiloDoTema(color);
}
