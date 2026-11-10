/**
 * Datas dos testes. Reservas sempre no futuro: daqui a alguns dias, num dia útil (seg a sex),
 * calculadas no fuso do negócio de teste (America/Sao_Paulo).
 */

export const FUSO = "America/Sao_Paulo";

/** Dia de reserva: `diasAFrente` a partir de hoje, pulando sábado e domingo. Formato "YYYY-MM-DD". */
export function diaDeReserva(diasAFrente = 3): string {
  const fmtData = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const fmtSemana = new Intl.DateTimeFormat("en-US", { timeZone: FUSO, weekday: "short" });

  let instante = Date.now() + diasAFrente * 24 * 60 * 60 * 1000;
  for (;;) {
    const semana = fmtSemana.format(new Date(instante));
    if (semana !== "Sat" && semana !== "Sun") return fmtData.format(new Date(instante));
    instante += 24 * 60 * 60 * 1000;
  }
}

/**
 * Nome acessível do link do dia na página pública (ex.: "qui 13 nov"), como `rotuloDia` monta.
 * Usado para achar o botão do dia pelo texto, não pela URL.
 */
export function nomeDoLinkDoDia(dia: string): RegExp {
  const data = new Date(`${dia}T12:00:00Z`);
  const fmt = (opcoes: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("pt-BR", { ...opcoes, timeZone: "UTC" }).format(data).replace(".", "");
  const semana = fmt({ weekday: "short" });
  const numero = fmt({ day: "2-digit" });
  const mes = fmt({ month: "short" });
  return new RegExp(`${semana}\\s*${numero}\\s*${mes}`, "i");
}
