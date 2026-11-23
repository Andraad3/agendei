import type { CSSProperties } from "react";
import { ACCENT_COLORS, type AccentColor } from "@/lib/validation/business-profile";

/**
 * Temas Bilhete das 6 cores de negócio: única tabela de cores do negócio. O valor salvo no banco
 * continua sendo a chave ("blue", "green"...).
 */
export type PaletaNegocio = {
  /** Fundo cheio da página pública. */
  fundo: string;
  /** Tom mais fundo, para estados sobre o fundo cheio. */
  profundo: string;
  /** Texto sobre `fundo` e `profundo`. */
  texto: string;
  /** Papel do bilhete. */
  ticket: string;
  /** Texto sobre o bilhete. */
  ticketTexto: string;
  /** Contorno de foco sobre o fundo cheio. */
  foco: string;
  /** Cor do negócio sobre superfícies neutras (botões, bordas e links). */
  destaque: string;
  /** Texto sobre `destaque`. */
  destaqueTexto: string;
};

export type TemaNegocio = { nome: string; claro: PaletaNegocio; escuro: PaletaNegocio };

const PAPEL = { texto: "#FFFDF2", ticket: "#FFE66B", ticketTexto: "#1F1600", foco: "#FFE66B" } as const;
const TINTA_ESCURA = "#14110A";

function tema(
  nome: string,
  claro: { fundo: string; profundo: string },
  escuro: { fundo: string; profundo: string; destaque: string },
): TemaNegocio {
  return {
    nome,
    claro: { ...PAPEL, ...claro, destaque: claro.fundo, destaqueTexto: PAPEL.texto },
    escuro: { ...PAPEL, ...escuro, destaqueTexto: TINTA_ESCURA },
  };
}

export const TEMAS_NEGOCIO: Record<AccentColor, TemaNegocio> = {
  blue: tema("Azul", { fundo: "#1F5FBF", profundo: "#123F85" }, { fundo: "#143F80", profundo: "#0D2C5C", destaque: "#8DB8FF" }),
  green: tema("Verde", { fundo: "#1C6B3A", profundo: "#124A27" }, { fundo: "#134A29", profundo: "#0C331C", destaque: "#6FD39A" }),
  purple: tema("Roxo", { fundo: "#6D2FB5", profundo: "#4A1D80" }, { fundo: "#4A2080", profundo: "#33155A", destaque: "#C7A6FF" }),
  orange: tema("Laranja", { fundo: "#A83C0B", profundo: "#7E2B06" }, { fundo: "#7C2D08", profundo: "#561F05", destaque: "#FFAB7A" }),
  pink: tema("Rosa", { fundo: "#A3195B", profundo: "#700E3D" }, { fundo: "#731040", profundo: "#500A2C", destaque: "#FF9CCB" }),
  teal: tema("Turquesa", { fundo: "#0A6456", profundo: "#06443B" }, { fundo: "#07473D", profundo: "#04312A", destaque: "#5FD6C2" }),
};

/** Valor fora da lista cai no azul, como sempre foi na página pública. */
export function chaveDoTema(valor?: string | null): AccentColor {
  return ACCENT_COLORS.includes(valor as AccentColor) ? (valor as AccentColor) : "blue";
}

/** Variáveis CSS do tema; `light-dark()` escolhe a paleta pelo `color-scheme` do elemento. */
export function estiloDoTema(valor?: string | null): CSSProperties {
  const { claro, escuro } = TEMAS_NEGOCIO[chaveDoTema(valor)];
  const par = (campo: keyof PaletaNegocio) => `light-dark(${claro[campo]}, ${escuro[campo]})`;
  return {
    "--negocio-fundo": par("fundo"),
    "--negocio-profundo": par("profundo"),
    "--negocio-texto": par("texto"),
    "--negocio-foco": par("foco"),
    "--accent": par("destaque"),
    "--accent-texto": par("destaqueTexto"),
  } as CSSProperties;
}
