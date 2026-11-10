import { z } from "zod";

/** Estado devolvido pelas Server Actions para os formulários do painel. */
export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
};

export const idleState: ActionState = { ok: false };

/** Verdadeiro se o Intl reconhece o fuso IANA (ex.: "America/Sao_Paulo"). */
export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const timeZoneSchema = z
  .string()
  .trim()
  .refine(isValidTimeZone, { message: "Fuso horário inválido" });

/** "HH:MM" de 00:00 a 23:59. */
export const HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Converte erros do Zod no formato `{ campo: mensagem }` (primeira mensagem por campo). */
export function toFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_form";
    if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

/** Lê um campo de checkbox do FormData ("on" quando marcado). */
export function checkboxValue(formData: FormData, name: string): boolean {
  return formData.get(name) === "on";
}

/** Texto de um campo do FormData (vazio quando ausente ou não é texto). */
export function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Fusos IANA para o select, com o do Brasil primeiro. */
export function listTimeZones(): string[] {
  const all =
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : ["America/Sao_Paulo"];
  const rest = all.filter((zone) => zone !== "America/Sao_Paulo");
  return ["America/Sao_Paulo", ...rest];
}
