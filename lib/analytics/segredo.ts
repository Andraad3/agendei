/**
 * Segredo do identificador de visitante (ANALYTICS_SECRET). Mesmo padrão de BOOKING_TOKEN_SECRET
 * (lib/booking-token.ts): em produção, falta = erro; fora dela, um valor de dev com aviso único.
 * A falta em produção também derruba o boot (instrumentation.ts), não só a primeira coleta.
 */

/** Valor fixo só de desenvolvimento. Nunca usado em produção. */
const SEGREDO_DEV = "agendei-analytics-dev-only-nao-usar-em-producao";

let avisoEmitido = false;

export function obterSegredoDoAnalytics(
  env: Record<string, string | undefined> = process.env,
  avisar: (mensagem: string) => void = (m) => console.warn(m),
): string {
  const segredo = env.ANALYTICS_SECRET;
  if (segredo) return segredo;
  if (env.NODE_ENV === "production") {
    throw new Error("ANALYTICS_SECRET não definido: obrigatório em produção");
  }
  if (!avisoEmitido) {
    avisoEmitido = true;
    avisar("[analytics] ANALYTICS_SECRET ausente: usando segredo fixo de desenvolvimento.");
  }
  return SEGREDO_DEV;
}
