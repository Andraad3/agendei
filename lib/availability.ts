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
  void input;
  throw new Error("computeAvailability: não implementado (T2)");
}
