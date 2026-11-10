/**
 * Formatação de data/hora para e-mails. O instante é guardado em UTC; a conversão
 * para o fuso do negócio acontece só aqui, na borda (AGENTS.md).
 */
export function formatBookingWhen(instant: Date, timeZone: string): string {
  const fmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  // "segunda-feira, 02 de julho de 2035 às 10:00" (o pt-BR pode variar só na pontuação)
  return fmt.format(instant).replace(/, (\d{2}:\d{2})$/, " às $1");
}

/** Apenas a data local (YYYY-MM-DD) do instante no fuso dado. Útil em testes e no assunto. */
export function localDateKey(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
