import { z } from "zod";

export const ACCENT_COLORS = ["blue", "green", "purple", "orange", "pink", "teal"] as const;
export type AccentColor = (typeof ACCENT_COLORS)[number];

export const accentColorSchema = z.enum(ACCENT_COLORS);

/** Converte os formatos de contato do formulário para valores seguros e canônicos. */
export function normalizarWhatsapp(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return digitos;
}

export function normalizarInstagram(valor: string): string {
  const texto = valor.trim().replace(/^@/, "");
  const url = texto.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)\/?(?:[?#].*)?$/i);
  return (url?.[1] ?? texto).replace(/^@/, "");
}

const campoOpcional = (max: number, mensagem: string) =>
  z.string().trim().transform((value) => value || null).refine((value) => value === null || value.length <= max, mensagem);

export const businessProfileSchema = z.object({
  bio: campoOpcional(160, "A bio pode ter no máximo 160 caracteres"),
  whatsapp: z
    .string()
    .trim()
    .transform((value) => (value ? normalizarWhatsapp(value) : null))
    .pipe(z.string().regex(/^\d{10,15}$/, "Informe um WhatsApp válido com DDI").nullable()),
  instagram: z
    .string()
    .trim()
    .transform((value) => (value ? normalizarInstagram(value) : null))
    .pipe(z.string().regex(/^[A-Za-z0-9._]{1,30}$/, "Informe um usuário válido do Instagram").nullable()),
  address: campoOpcional(200, "O endereço pode ter no máximo 200 caracteres"),
  accentColor: accentColorSchema,
});

export type BusinessProfileInput = z.infer<typeof businessProfileSchema>;

export const ACCENT_HEX: Record<AccentColor, string> = {
  blue: "#2563eb",
  green: "#16a34a",
  purple: "#9333ea",
  orange: "#ea580c",
  pink: "#db2777",
  teal: "#0d9488",
};

export function corDestaque(accent: AccentColor): string {
  return ACCENT_HEX[accent];
}
