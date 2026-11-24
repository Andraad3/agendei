/**
 * Formatação de datas e preços da página pública. Tudo no fuso do negócio: o instante
 * chega em UTC e só é convertido aqui, na borda.
 */

export function formatarPreco(centavos: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centavos / 100);
}

/** Preço de bilhete: sem centavos quando o valor é inteiro ("R$ 45", "R$ 45,50"). */
export function formatarPrecoCurto(centavos: number): string {
  const digitos = centavos % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: digitos, maximumFractionDigits: digitos }).format(centavos / 100);
}

export function formatarDuracao(minutos: number): string {
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

/** Hora local "HH:MM" do instante no fuso informado. */
export function formatarHora(instante: string | Date, fuso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: fuso,
  }).format(new Date(instante));
}

/** Data longa no fuso informado, ex.: "quinta-feira, 12 de novembro". */
export function formatarDataLonga(instante: string | Date, fuso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: fuso,
  }).format(new Date(instante));
}

/** Dia local "YYYY-MM-DD" de um instante no fuso informado. */
export function diaLocal(instante: Date, fuso: string): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: fuso,
  }).formatToParts(instante);
  const pega = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${pega("year")}-${pega("month")}-${pega("day")}`;
}

/** Os próximos `quantidade` dias (a partir de hoje, no fuso do negócio), "YYYY-MM-DD". */
export function proximosDias(agora: Date, fuso: string, quantidade = 14): string[] {
  const hoje = diaLocal(agora, fuso);
  const [ano, mes, dia] = hoje.split("-").map(Number);
  return Array.from({ length: quantidade }, (_, i) =>
    new Date(Date.UTC(ano, mes - 1, dia + i)).toISOString().slice(0, 10),
  );
}

/** Rótulo de um dia "YYYY-MM-DD" para o seletor (ex.: "qui, 12 nov"). Independe do fuso. */
export function rotuloDia(dia: string): { semana: string; numero: string; mes: string } {
  const data = new Date(`${dia}T12:00:00Z`);
  const fmt = (opcoes: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("pt-BR", { ...opcoes, timeZone: "UTC" }).format(data).replace(".", "");
  return {
    semana: fmt({ weekday: "short" }),
    numero: fmt({ day: "2-digit" }),
    mes: fmt({ month: "short" }),
  };
}

/** Nome longo do fuso em português, ex.: "horário de Brasília". */
export function nomeDoFuso(fuso: string): string {
  const parte = new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, timeZoneName: "long" })
    .formatToParts(new Date())
    .find((p) => p.type === "timeZoneName");
  return parte?.value ?? fuso;
}
