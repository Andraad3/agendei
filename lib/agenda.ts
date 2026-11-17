/**
 * Regras puras da agenda e do fuso horário do negócio. Sem banco, sem relógio implícito.
 *
 * Convenções:
 *   * Datas locais do negócio: "YYYY-MM-DD". Horas locais: "HH:MM".
 *   * Instantes: `Date` (UTC por dentro) ou ISO 8601 com `Z`.
 *   * A conversão local <-> UTC usa `Intl` (sem dependências extras).
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLocalDate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(y, m - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
}

/** Soma dias a uma data local "YYYY-MM-DD" (aritmética de calendário, sem fuso). */
export function addDaysToLocalDate(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return next.toISOString().slice(0, 10);
}

/** 0 = domingo ... 6 = sábado. */
export function weekdayOfLocalDate(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Segunda-feira da semana que contém a data (semana começa na segunda). */
export function startOfWeekLocal(date: string): string {
  const offset = (weekdayOfLocalDate(date) + 6) % 7;
  return addDaysToLocalDate(date, -offset);
}

/** Offset do fuso em ms (local - UTC) no instante dado. */
function timeZoneOffsetMs(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wallAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return wallAsUtc - Math.floor(instantMs / 1000) * 1000;
}

/**
 * Converte um horário de parede do negócio ("2026-11-10", "09:30") para o instante UTC.
 * Horas inexistentes (pulo do horário de verão, ex. 02:30 em março) não lançam erro e
 * são resolvidas com o offset anterior à transição; horas repetidas (volta do horário
 * de verão) usam a primeira ocorrência (offset antes da transição).
 */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wallMs = Date.UTC(y, m - 1, d, hh, mm, 0);
  const firstGuess = wallMs - timeZoneOffsetMs(wallMs, timeZone);
  return new Date(wallMs - timeZoneOffsetMs(firstGuess, timeZone));
}

/** Data e hora de parede do negócio para um instante. */
export function utcToZonedParts(instant: Date, timeZone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
}

/** Intervalo [from, to) de um dia local, em UTC. */
export function localDayRange(date: string, timeZone: string): { from: Date; to: Date } {
  return {
    from: zonedTimeToUtc(date, "00:00", timeZone),
    to: zonedTimeToUtc(addDaysToLocalDate(date, 1), "00:00", timeZone),
  };
}

/** Intervalo [from, to) da semana (segunda a segunda) que contém a data local. */
export function localWeekRange(date: string, timeZone: string): { from: Date; to: Date } {
  const monday = startOfWeekLocal(date);
  return {
    from: zonedTimeToUtc(monday, "00:00", timeZone),
    to: zonedTimeToUtc(addDaysToLocalDate(monday, 7), "00:00", timeZone),
  };
}

/**
 * Lê o texto de um `tstzrange` do PostgREST, ex.:
 * `["2026-11-10 12:00:00+00","2026-11-10 12:30:00+00")`. Aceita também ISO com `T`/`Z`.
 */
export function parseTstzRange(text: string): { start: Date; end: Date } | null {
  const inner = text.trim().replace(/^[[(]/, "").replace(/[\])]$/, "");
  const [rawStart, rawEnd] = inner.split(",");
  if (rawStart === undefined || rawEnd === undefined) return null;
  const start = parsePgTimestamp(rawStart);
  const end = parsePgTimestamp(rawEnd);
  if (!start || !end) return null;
  return { start, end };
}

function parsePgTimestamp(raw: string): Date | null {
  let value = raw.trim().replace(/^"|"$/g, "").replace(" ", "T");
  // "+00" -> "+00:00"; mantém "Z" como está.
  value = value.replace(/([+-]\d{2})$/, "$1:00");
  // Date só aceita até milissegundos.
  value = value.replace(/(\.\d{3})\d+/, "$1");
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms);
}

/** Reserva já pronta para exibição, com instantes em ISO UTC (vindo do servidor). */
export type AgendaBooking = {
  id: string;
  start: string;
  end: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  staffName: string;
  staffId: string;
  status: string;
};

/** Agrupa reservas por dia local do negócio ("YYYY-MM-DD"), ordenadas por início. */
export function groupBookingsByLocalDay(
  bookings: AgendaBooking[],
  timeZone: string,
): Map<string, AgendaBooking[]> {
  const sorted = [...bookings].sort((a, b) => a.start.localeCompare(b.start));
  const groups = new Map<string, AgendaBooking[]>();
  for (const booking of sorted) {
    const { date } = utcToZonedParts(new Date(booking.start), timeZone);
    const list = groups.get(date);
    if (list) list.push(booking);
    else groups.set(date, [booking]);
  }
  return groups;
}

export type AgendaDay = {
  /** "YYYY-MM-DD" local. */
  date: string;
  /** Dia do mês, ex. "10". */
  dayOfMonth: string;
  /** Rótulo curto em pt-BR, ex. "seg". */
  weekdayLabel: string;
};

/** Os 7 dias (segunda a domingo) da semana que contém a data local. */
export function buildWeekGrid(date: string): AgendaDay[] {
  const monday = startOfWeekLocal(date);
  const labels = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
  return labels.map((weekdayLabel, index) => {
    const day = addDaysToLocalDate(monday, index);
    return { date: day, dayOfMonth: day.slice(8, 10), weekdayLabel };
  });
}

/** Números do topo da agenda, calculados só com as reservas confirmadas do período visível. */
export type ResumoAgenda = {
  total: number;
  minutosAgendados: number;
  profissionais: number;
  proxima: AgendaBooking | null;
};

/**
 * Status que aparecem na agenda: confirmada (pendente), concluída e falta. A cancelada sai da
 * lista (ver lib/agenda-realtime.ts). Quem decide é este função, para dono e profissional.
 */
export const STATUS_NA_AGENDA = ["confirmed", "completed", "no_show"] as const;

export function apareceNaAgenda(status: string): boolean {
  return (STATUS_NA_AGENDA as readonly string[]).includes(status);
}

/**
 * Resumo do dia/semana. `total` conta tudo que aparece na agenda. Tempo agendado, profissionais
 * com horário e "próximo atendimento" só consideram as confirmadas (compromissos ainda pendentes).
 */
export function resumoDaAgenda(bookings: AgendaBooking[], agora: Date): ResumoAgenda {
  const visiveis = bookings.filter((b) => apareceNaAgenda(b.status));
  const confirmadas = bookings.filter((b) => b.status === "confirmed");
  const minutosAgendados = confirmadas.reduce(
    (soma, b) => soma + Math.round((Date.parse(b.end) - Date.parse(b.start)) / 60_000),
    0,
  );
  const proxima =
    confirmadas
      .filter((b) => Date.parse(b.start) > agora.getTime())
      .sort((a, b) => a.start.localeCompare(b.start))[0] ?? null;
  return {
    total: visiveis.length,
    minutosAgendados,
    profissionais: new Set(confirmadas.map((b) => b.staffId)).size,
    proxima,
  };
}

/** "1h30", "45 min", "2h". */
export function formatarMinutos(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}
