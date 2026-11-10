import { z } from "zod";

/**
 * Converte um preço digitado em reais ("50", "50,00", "1.250,90", "R$ 35") para centavos.
 * Devolve null quando não for um valor monetário válido.
 */
export function parsePriceToCents(input: string): number | null {
  const cleaned = input.replace(/R\$/gi, "").replace(/\s/g, "");
  if (cleaned === "") return null;

  let normalized: string;
  if (cleaned.includes(",")) {
    // formato brasileiro: ponto é separador de milhar, vírgula é decimal
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else {
    normalized = cleaned;
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;

  const [reais, centavos = ""] = normalized.split(".");
  const cents = Number(reais) * 100 + Number(centavos.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Centavos em texto para o formulário, ex.: 4500 -> "45,00". */
export function formatCentsForInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export const MAX_PRICE_CENTS = 1_000_000_00; // R$ 1.000.000,00

const serviceFieldsSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do serviço").max(80, "Nome muito longo"),
  durationMinutes: z.coerce
    .number({ error: "Informe a duração em minutos" })
    .int("Use minutos inteiros")
    .min(5, "A duração mínima é de 5 minutos")
    .max(600, "A duração máxima é de 600 minutos"),
  price: z.string().trim(),
  active: z.boolean(),
});

/** Entrada do formulário (preço em texto) -> saída pronta para o banco (`price_cents`). */
export const serviceSchema = serviceFieldsSchema.transform(({ price, ...rest }, ctx) => {
  const priceCents = parsePriceToCents(price);
  if (priceCents === null) {
    ctx.addIssue({ code: "custom", path: ["price"], message: "Preço inválido. Ex.: 45,00" });
    return z.NEVER;
  }
  if (priceCents > MAX_PRICE_CENTS) {
    ctx.addIssue({ code: "custom", path: ["price"], message: "Preço acima do limite" });
    return z.NEVER;
  }
  return { ...rest, priceCents };
});

export type ServiceInput = z.output<typeof serviceSchema>;
