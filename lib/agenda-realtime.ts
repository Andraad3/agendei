/**
 * Regras puras da agenda em tempo real (T6). Sem React, sem Supabase, sem relógio.
 *
 * O Realtime entrega só as colunas de `bookings` (ids, instantes e status), então
 * nomes de serviço e profissional vêm de mapas `id -> nome` do Server Component.
 * A lista é indexada pelo `id` da reserva: eventos repetidos ou que chegam fora de
 * ordem nunca duplicam um item (cada evento sobrescreve ou remove a mesma chave).
 */

import { parseTstzRange, type AgendaBooking } from "./agenda";

/** Campos de `bookings` que a agenda usa, como vêm na consulta com joins do Server Component e do navegador. */
export type AgendaBookingRow = {
  id: string;
  period: string;
  customer_name: string;
  customer_phone: string;
  services: { name: string } | null;
  staff: { name: string } | null;
};

/** Select do PostgREST usado pela agenda (servidor e navegador). */
export const AGENDA_BOOKING_SELECT = "id, period, customer_name, customer_phone, services(name), staff(name)" as const;

/** Converte a linha da consulta com joins em `AgendaBooking`. `null` se o período não puder ser lido. */
export function toAgendaBooking(row: AgendaBookingRow): AgendaBooking | null {
  const parsed = parseTstzRange(String(row.period));
  if (!parsed) return null;
  return {
    id: row.id,
    start: parsed.start.toISOString(),
    end: parsed.end.toISOString(),
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    serviceName: row.services?.name ?? "Serviço",
    staffName: row.staff?.name ?? "Profissional",
  };
}

/** Linha de `bookings` como chega no payload do `postgres_changes` (todas as colunas). */
export type RealtimeBookingRow = {
  id: string;
  business_id: string;
  staff_id: string;
  service_id: string;
  period: string;
  status: string;
  customer_name: string;
  customer_phone: string;
};

export type NameLookup = {
  /** service_id -> nome. */
  serviceNames: Readonly<Record<string, string>>;
  /** staff_id -> nome. */
  staffNames: Readonly<Record<string, string>>;
};

/**
 * Monta a reserva a partir do payload usando os mapas de nomes.
 * Devolve `null` se faltar algum nome (o chamador busca a linha no navegador) ou se o período for inválido.
 */
export function realtimeRowToAgendaBooking(row: RealtimeBookingRow, names: NameLookup): AgendaBooking | null {
  const serviceName = names.serviceNames[row.service_id];
  const staffName = names.staffNames[row.staff_id];
  if (serviceName === undefined || staffName === undefined) return null;
  return toAgendaBooking({
    id: row.id,
    period: row.period,
    customer_name: row.customer_name,
    customer_phone: row.customer_phone,
    services: { name: serviceName },
    staff: { name: staffName },
  });
}

/** Mudança já resolvida para aplicar na lista. */
export type BookingChange =
  /** INSERT ou UPDATE. `confirmed` = `status === "confirmed"`; só reservas confirmadas aparecem na agenda. */
  | { type: "upsert"; booking: AgendaBooking; confirmed: boolean }
  /** DELETE. */
  | { type: "delete"; id: string };

export type InstantRange = { from: string; to: string };

/** Reserva sobrepõe o intervalo visível `[from, to)`. */
export function isWithinRange(booking: Pick<AgendaBooking, "start" | "end">, range: InstantRange): boolean {
  return Date.parse(booking.start) < Date.parse(range.to) && Date.parse(booking.end) > Date.parse(range.from);
}

/** Ordenação estável por início; empates pelo id. */
export function sortBookings(bookings: readonly AgendaBooking[]): AgendaBooking[] {
  return [...bookings].sort((a, b) => {
    if (a.start !== b.start) return Date.parse(a.start) - Date.parse(b.start);
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Aplica uma mudança e devolve a nova lista (a entrada não é alterada).
 *
 * - INSERT/UPDATE confirmado dentro do intervalo: entra, ou substitui o item de mesmo `id`
 *   (remarcação de período ou profissional move/atualiza o item).
 * - UPDATE para outro status (cancelada, concluída, falta): sai da lista. Decisão: cancelada some
 *   (a UI mostra um aviso), em vez de ficar riscada, porque a agenda só lista reservas confirmadas.
 * - Confirmado mas fora do intervalo visível: sai (se estava) ou é ignorado.
 * - DELETE: sai. Id desconhecido: sem efeito.
 * - Eventos repetidos são idempotentes: a chave é o `id`.
 */
export function applyBookingChange(
  bookings: readonly AgendaBooking[],
  change: BookingChange,
  range: InstantRange,
): AgendaBooking[] {
  const byId = new Map<string, AgendaBooking>();
  for (const booking of bookings) byId.set(booking.id, booking);

  if (change.type === "delete") {
    byId.delete(change.id);
  } else if (change.confirmed && isWithinRange(change.booking, range)) {
    byId.set(change.booking.id, change.booking);
  } else {
    byId.delete(change.booking.id);
  }

  return sortBookings([...byId.values()]);
}

/** Primeiro degrau do backoff de reconexão do canal e da ressincronização. */
export const RETRY_BASE_MS = 1_000;
/** Teto do backoff: depois disso, o intervalo entre tentativas não cresce mais. */
export const RETRY_CAP_MS = 30_000;

/**
 * Atraso antes da tentativa `attempt` (0 = a primeira). Backoff exponencial com jitter:
 * o degrau cheio é `RETRY_BASE_MS * 2^attempt` até `RETRY_CAP_MS`, e o atraso sorteado fica
 * entre a metade e o degrau cheio. O jitter espalha as reconexões de vários dono (ou abas) que
 * caíram juntos, para não baterem no Realtime no mesmo instante. `random` devolve [0, 1).
 */
export function nextRetryDelay(attempt: number, random: () => number = Math.random): number {
  if (!Number.isInteger(attempt) || attempt < 0) {
    throw new RangeError(`attempt inválido: ${attempt}`);
  }
  const degrau = Math.min(RETRY_CAP_MS, RETRY_BASE_MS * 2 ** Math.min(attempt, 30));
  const sorteio = Math.min(1, Math.max(0, random()));
  return Math.round(degrau / 2 + (degrau / 2) * sorteio);
}
