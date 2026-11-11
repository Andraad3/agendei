/**
 * Hub de LISTEN do canal `booking_changes` (trigger de db/migrations/0007_notify.sql).
 *
 * Uma conexão dedicada por processo: `sql.listen` reserva uma conexão do pool para escutar, e o
 * driver `postgres` reconecta e refaz o LISTEN sozinho (o `onlisten` é chamado de novo). Os eventos
 * são distribuídos em memória para os assinantes do negócio. Não importa nada do Next, para que o
 * hub possa ser testado com o banco direto.
 *
 * Só ids chegam no payload (`op`, `id`, `business_id`). Quem recebe busca os dados pela sessão do
 * dono; o hub nunca entrega dados de cliente.
 */

import { nextRetryDelay } from "@/lib/agenda-realtime";
import { createSql, type Sql } from "@/lib/db/client";

export const BOOKING_CHANNEL = "booking_changes";

export type BookingOp = "INSERT" | "UPDATE" | "DELETE";

/** O que o assinante recebe: uma mudança de reserva, ou "a conexão voltou" (é preciso ressincronizar). */
export type HubEvent = { kind: "booking"; op: BookingOp; id: string } | { kind: "resync" };

export type BookingNotify = { op: BookingOp; id: string; businessId: string };

const OPS: ReadonlySet<string> = new Set<BookingOp>(["INSERT", "UPDATE", "DELETE"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lê o payload do NOTIFY. Malformado (JSON inválido, campo faltando, op desconhecido): `null`. */
export function parseBookingNotify(payload: string): BookingNotify | null {
  let data: unknown;
  try {
    data = JSON.parse(payload);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { op, id, business_id: businessId } = data as Record<string, unknown>;
  if (typeof op !== "string" || !OPS.has(op)) return null;
  if (typeof id !== "string" || !UUID_RE.test(id)) return null;
  if (typeof businessId !== "string" || !UUID_RE.test(businessId)) return null;
  return { op: op as BookingOp, id, businessId };
}

export type BookingHub = {
  /** Assina as mudanças de um negócio. Devolve a função que cancela a assinatura. */
  subscribe(businessId: string, callback: (event: HubEvent) => void): () => void;
  /** Resolve quando o LISTEN está ativo pela primeira vez. */
  ready(): Promise<void>;
};

type Subscriber = { callback: (event: HubEvent) => void };

/** Cria um hub sobre `sql`. Quem chama decide a conexão (o singleton usa uma conexão só para LISTEN). */
export function createBookingHub(sql: Sql): BookingHub {
  const subscribers = new Map<string, Set<Subscriber>>();
  let markReady: () => void = () => {};
  const readyPromise = new Promise<void>((resolve) => {
    markReady = resolve;
  });
  let listened = false;
  let failures = 0;

  const deliver = (businessId: string, event: HubEvent) => {
    const set = subscribers.get(businessId);
    if (!set) return;
    for (const subscriber of [...set]) {
      try {
        subscriber.callback(event);
      } catch (err) {
        // Um assinante com erro não pode derrubar os outros.
        console.error("[booking-hub] assinante falhou", err);
      }
    }
  };

  const broadcastResync = () => {
    for (const businessId of subscribers.keys()) deliver(businessId, { kind: "resync" });
  };

  const onNotify = (payload: string) => {
    const evento = parseBookingNotify(payload);
    if (!evento) return;
    deliver(evento.businessId, { kind: "booking", op: evento.op, id: evento.id });
  };

  const onListen = () => {
    failures = 0;
    if (listened) {
      // Reconexão do driver: eventos enviados durante a queda se perderam. Avisa os assinantes.
      broadcastResync();
    }
    listened = true;
    markReady();
  };

  const start = () => {
    sql.listen(BOOKING_CHANNEL, onNotify, onListen).catch((err: unknown) => {
      // O driver reconecta sozinho depois de uma queda; isto cobre só a falha do primeiro LISTEN.
      console.error("[booking-hub] LISTEN falhou; tentando de novo", err);
      const delay = nextRetryDelay(failures++, Math.random);
      setTimeout(start, delay);
    });
  };
  start();

  return {
    subscribe(businessId, callback) {
      let set = subscribers.get(businessId);
      if (!set) {
        set = new Set();
        subscribers.set(businessId, set);
      }
      // Objeto novo por assinatura: a mesma função passada duas vezes vira duas assinaturas.
      const subscriber: Subscriber = { callback };
      set.add(subscriber);
      return () => {
        const atual = subscribers.get(businessId);
        if (!atual) return;
        atual.delete(subscriber);
        if (atual.size === 0) subscribers.delete(businessId);
      };
    },
    ready: () => readyPromise,
  };
}

type ComHub = typeof globalThis & { __agendeiBookingHub?: BookingHub };

/**
 * Hub do processo (singleton em globalThis, para o hot reload do Next não abrir conexão nova a
 * cada edição). Usa um pool de uma conexão: ela fica reservada ao LISTEN.
 */
export function getBookingHub(): BookingHub {
  const g = globalThis as ComHub;
  g.__agendeiBookingHub ??= createBookingHub(createSql({ max: 1 }));
  return g.__agendeiBookingHub;
}
