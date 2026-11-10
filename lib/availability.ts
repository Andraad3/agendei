import {
  localDateToWallMs,
  localToUtcMs,
  localWeekday,
  timeOfDayToMs,
} from "@/lib/time";

const MINUTE_MS = 60_000;

/**
 * Cálculo de disponibilidade (T2). Função pura: sem banco, sem relógio implícito.
 *
 * CONTRATO congelado pelo coordenador antes da fase 2. A T2 implementa o corpo;
 * a T4 consome. Não mude as assinaturas sem combinar.
 */

/** Horário semanal de um profissional, em hora local do negócio. */
export type WorkingHoursInput = {
  staffId: string;
  /** 0 = domingo ... 6 = sábado (igual ao Postgres `extract(dow)`). */
  weekday: number;
  /** "HH:MM" ou "HH:MM:SS", hora local. */
  start: string;
  end: string;
};

/**
 * Intervalo ocupado de um profissional, em UTC, semiaberto [start, end).
 * `booking`: reserva confirmada (o buffer se aplica em volta dela).
 * `time_off`: bloqueio (sem buffer).
 */
export type BusyInterval = {
  staffId: string;
  start: Date;
  end: Date;
  kind: "booking" | "time_off";
};

export type AvailabilityInput = {
  /** Dia local do negócio, "YYYY-MM-DD". */
  date: string;
  /** Fuso IANA do negócio, ex. "America/Sao_Paulo". */
  timezone: string;
  durationMinutes: number;
  bufferMinutes: number;
  minNoticeMinutes: number;
  /** Instante atual (injetado para testes). */
  now: Date;
  /** Profissionais candidatos (1 para um profissional específico; vários para "qualquer um"). */
  staffIds: string[];
  workingHours: WorkingHoursInput[];
  busy: BusyInterval[];
  /** Granularidade dos inícios de slot, em minutos, alinhada ao início do expediente. Padrão 15. */
  stepMinutes?: number;
};

export type Slot = {
  /** ISO 8601 em UTC (ex. "2026-11-12T12:00:00.000Z"). */
  start: string;
  end: string;
  /** Quem pode atender esse horário (ordem estável de `staffIds`). */
  staffIds: string[];
};

/**
 * Devolve os slots livres do dia, ordenados por `start`, sem duplicatas.
 * Mesma regra da RPC `create_booking`: o atendimento cabe inteiro num expediente
 * do mesmo dia local, não toca `time_off`, e o período expandido em
 * `bufferMinutes` para os dois lados não toca reservas; e `start >= now + minNotice`.
 */
export function computeAvailability(input: AvailabilityInput): Slot[] {
  const stepMinutes = input.stepMinutes ?? 15;
  assertPositiveInt(input.durationMinutes, "durationMinutes");
  assertPositiveInt(stepMinutes, "stepMinutes");
  assertNonNegativeInt(input.bufferMinutes, "bufferMinutes");
  assertNonNegativeInt(input.minNoticeMinutes, "minNoticeMinutes");

  const durationMs = input.durationMinutes * MINUTE_MS;
  const stepMs = stepMinutes * MINUTE_MS;
  const bufferMs = input.bufferMinutes * MINUTE_MS;
  const earliestMs = input.now.getTime() + input.minNoticeMinutes * MINUTE_MS;
  const dayWallMs = localDateToWallMs(input.date);
  const weekday = localWeekday(input.date);

  // Um mesmo profissional pode ter mais de um expediente no dia (ex.: 09–12 e 13–18).
  // Cada expediente vale sozinho: o atendimento precisa caber inteiro em um deles.
  const busyByStaff = groupBy(input.busy, (b) => b.staffId);
  const shifts = groupBy(
    input.workingHours.filter((wh) => wh.weekday === weekday),
    (wh) => wh.staffId,
  );

  // Inícios de cada profissional, em ordem de chegada. Depois agrupamos por instante.
  const byStart = new Map<number, string[]>();
  for (const staffId of new Set(input.staffIds)) {
    const busy = busyByStaff.get(staffId) ?? [];
    const starts = new Set<number>();

    for (const wh of shifts.get(staffId) ?? []) {
      const shiftStart = localToUtcMs(dayWallMs + timeOfDayToMs(wh.start), input.timezone);
      const shiftEnd = localToUtcMs(dayWallMs + timeOfDayToMs(wh.end), input.timezone);

      for (let t = shiftStart; t + durationMs <= shiftEnd; t += stepMs) {
        if (t < earliestMs || starts.has(t)) continue;
        if (isBlocked(t, t + durationMs, bufferMs, busy)) continue;
        starts.add(t);
      }
    }

    for (const t of starts) {
      const who = byStart.get(t);
      if (who) who.push(staffId);
      else byStart.set(t, [staffId]);
    }
  }

  return [...byStart.keys()]
    .sort((a, b) => a - b)
    .map((t) => ({
      start: new Date(t).toISOString(),
      end: new Date(t + durationMs).toISOString(),
      staffIds: byStart.get(t) ?? [],
    }));
}

/**
 * Um atendimento [start, end) está bloqueado se toca um `time_off` (sem buffer) ou se,
 * expandido em `bufferMs` para os dois lados, toca uma `booking` (mesma regra da RPC).
 */
function isBlocked(start: number, end: number, bufferMs: number, busy: BusyInterval[]): boolean {
  return busy.some((b) => {
    const bStart = b.start.getTime();
    const bEnd = b.end.getTime();
    if (b.kind === "time_off") return start < bEnd && bStart < end;
    return start - bufferMs < bEnd && bStart < end + bufferMs;
  });
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

function assertPositiveInt(value: number, name: string) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} deve ser um inteiro positivo: ${value}`);
  }
}

function assertNonNegativeInt(value: number, name: string) {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} deve ser um inteiro não negativo: ${value}`);
  }
}
