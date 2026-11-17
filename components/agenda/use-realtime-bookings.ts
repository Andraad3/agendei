"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { apareceNaAgenda, utcToZonedParts, type AgendaBooking } from "@/lib/agenda";
import {
  applyBookingChange,
  nextRetryDelay,
  sortBookings,
  type AgendaBookingWithStatus,
  type InstantRange,
} from "@/lib/agenda-realtime";

/** Tempo com o realce cheio. Depois disso, a cor esmaece em 1 s (classe `duration-1000`): ~5 s no total. */
export const HIGHLIGHT_MS = 4000;
/** Tempo que o aviso "Nova reserva" fica na tela. */
export const NOTICE_MS = 5000;
const MAX_NOTICES = 3;
const RESYNC_ATTEMPTS = 3;
/**
 * Ressincronização periódica (com a aba visível e o stream ativo). Eventos podem se perder sem
 * aviso (ex.: logo depois de reiniciar o servidor), e a agenda não pode ficar defasada até o dono
 * trocar de aba. Uma busca a cada 30 s é barata.
 */
const PERIODIC_RESYNC_MS = 30_000;

export const STREAM_URL = "/api/painel/agenda/stream";
export const BOOKINGS_URL = "/api/painel/agenda/bookings";

/**
 * Endpoints do tempo real. O dono usa os padrões; o profissional passa os dele (mesmo contrato:
 * SSE com `ready` e `booking`, e leitura `?from&to` / `?id`).
 */
export type AgendaEndpoints = { stream: string; bookings: string };
export const ENDPOINTS_DO_DONO: AgendaEndpoints = { stream: STREAM_URL, bookings: BOOKINGS_URL };
const LOGIN_URL = "/login";

export type ConnectionState = "connecting" | "live" | "reconnecting";

export type AgendaNotice = { key: number; text: string };

export type UseRealtimeBookingsOptions = {
  timezone: string;
  range: InstantRange;
  initialBookings: AgendaBooking[];
  endpoints?: AgendaEndpoints;
};

/** Resposta de uma leitura: dados, sem sessão (401) ou reserva inexistente (404). Erro de rede lança. */
type Lido<T> = { status: "ok"; data: T } | { status: "unauthorized" } | { status: "not-found" };

async function lerJson<T>(url: string): Promise<Lido<T>> {
  const res = await fetch(url, { cache: "no-store", credentials: "same-origin" });
  if (res.status === 401) return { status: "unauthorized" };
  if (res.status === 404) return { status: "not-found" };
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
  return { status: "ok", data: (await res.json()) as T };
}

function buscarIntervalo(bookingsUrl: string, range: InstantRange): Promise<Lido<AgendaBooking[]>> {
  const query = `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
  return lerJson<AgendaBooking[]>(`${bookingsUrl}?${query}`);
}

function buscarReserva(bookingsUrl: string, id: string): Promise<Lido<AgendaBookingWithStatus>> {
  return lerJson<AgendaBookingWithStatus>(`${bookingsUrl}?id=${encodeURIComponent(id)}`);
}

type MensagemBooking = { op: string; id: string };

function lerMensagem(data: string): MensagemBooking | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const { op, id } = parsed as Record<string, unknown>;
  if (typeof op !== "string" || typeof id !== "string") return null;
  return { op, id };
}

/**
 * Mantém a lista de reservas do intervalo atualizada pelo stream SSE (`/api/painel/agenda/stream`).
 * Cada evento `booking` traz só `{op, id}`: INSERT/UPDATE busca a reserva por id, DELETE remove por id.
 * `ready` marca "ao vivo" e ressincroniza. Também ressincroniza com a aba visível, a rede de volta
 * e a cada 30 s.
 *
 * O EventSource é fechado e reaberto aqui (não pela reconexão automática do navegador), com o
 * backoff de `nextRetryDelay`, para controlar o estado mostrado. Antes de reabrir, confere a sessão:
 * 401 manda para o login.
 *
 * A lista é reiniciada pelo pai (`key`) quando o intervalo muda.
 */
export function useRealtimeBookings({ timezone, range, initialBookings, endpoints = ENDPOINTS_DO_DONO }: UseRealtimeBookingsOptions) {
  const [bookings, setBookings] = useState<AgendaBooking[]>(initialBookings);
  const { stream: streamUrl, bookings: bookingsUrl } = endpoints;
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(() => new Set());
  const [notices, setNotices] = useState<AgendaNotice[]>([]);
  const router = useRouter();

  // Valores atuais para os callbacks do stream, que não são recriados a cada render.
  const latest = useRef({ timezone, range });
  useEffect(() => {
    latest.current = { timezone, range };
  }, [timezone, range]);

  const rangeFrom = range.from;
  const rangeTo = range.to;

  useEffect(() => {
    let active = true;
    /** Verdadeiro entre `ready` e o próximo erro: é o "ao vivo". */
    let live = false;
    /** Contador de eventos recebidos: se mudar durante uma busca, a busca pode estar defasada. */
    let eventSeq = 0;
    const bookingsNow: { current: AgendaBooking[] } = { current: initialBookings };
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const highlightTimers = new Map<string, ReturnType<typeof setTimeout>>();
    let noticeSeq = 0;
    /** Última busca de cada reserva: resposta de uma busca antiga, para a mesma reserva, é descartada. */
    const ultimaBuscaPorId = new Map<string, number>();
    let buscaSeq = 0;

    const later = (ms: number, fn: () => void) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        fn();
      }, ms);
      timers.add(timer);
      return timer;
    };

    const commit = (next: AgendaBooking[]) => {
      bookingsNow.current = next;
      setBookings(next);
    };

    const highlight = (id: string) => {
      setFreshIds((prev) => new Set(prev).add(id));
      clearTimeout(highlightTimers.get(id));
      const timer = later(HIGHLIGHT_MS, () => {
        highlightTimers.delete(id);
        setFreshIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      });
      highlightTimers.set(id, timer);
    };

    const notify = (text: string) => {
      const key = ++noticeSeq;
      setNotices((prev) => [...prev, { key, text }].slice(-MAX_NOTICES));
      later(NOTICE_MS, () => setNotices((prev) => prev.filter((n) => n.key !== key)));
    };

    const timeOf = (booking: AgendaBooking) => utcToZonedParts(new Date(booking.start), latest.current.timezone).time;

    const goToLogin = () => {
      active = false;
      closeStream();
      clearRetry();
      router.push(LOGIN_URL);
    };

    // --- Ressincronização da lista inteira ---------------------------------------------------
    /** Ressincronização que falhou é tentada de novo com backoff (antes ficava parada em "reconectando"). */
    let resyncTimer: ReturnType<typeof setTimeout> | null = null;
    let resyncAttempt = 0;
    const scheduleResync = () => {
      if (!active || resyncTimer) return;
      const delay = nextRetryDelay(resyncAttempt++, Math.random);
      resyncTimer = setTimeout(() => {
        resyncTimer = null;
        void resync();
      }, delay);
    };

    const resync = async () => {
      if (!active) return;
      try {
        for (let attempt = 0; attempt < RESYNC_ATTEMPTS && active; attempt++) {
          const seqAtStart = eventSeq;
          const lido = await buscarIntervalo(bookingsUrl, latest.current.range);
          if (!active) return;
          if (lido.status === "unauthorized") return goToLogin();
          if (lido.status !== "ok") return;
          // Um evento chegou durante a busca: a resposta pode não tê-lo, então busca de novo.
          if (eventSeq !== seqAtStart) continue;
          commit(sortBookings(lido.data));
          resyncAttempt = 0;
          return;
        }
      } catch {
        // A lista pode estar defasada: tenta de novo. O estado do stream não muda aqui.
        scheduleResync();
      }
    };

    // --- Eventos de reserva ------------------------------------------------------------------
    const onUpsert = async (id: string, op: "INSERT" | "UPDATE") => {
      eventSeq++;
      const seq = ++buscaSeq;
      ultimaBuscaPorId.set(id, seq);

      let lido: Lido<AgendaBookingWithStatus>;
      try {
        lido = await buscarReserva(bookingsUrl, id);
      } catch {
        // Sem conseguir buscar a reserva: ressincroniza a lista inteira.
        if (active) void resync();
        return;
      }
      if (!active) return;
      if (ultimaBuscaPorId.get(id) !== seq) return; // um evento mais novo para a mesma reserva
      if (lido.status === "unauthorized") return goToLogin();
      if (lido.status === "not-found") {
        commit(applyBookingChange(bookingsNow.current, { type: "delete", id }, latest.current.range));
        return;
      }

      const booking = lido.data;
      const before = bookingsNow.current;
      const wasPresent = before.some((b) => b.id === booking.id);
      const next = applyBookingChange(
        before,
        { type: "upsert", booking, visivel: apareceNaAgenda(booking.status) },
        latest.current.range,
      );
      commit(next);
      const isPresent = next.some((b) => b.id === booking.id);
      if (isPresent) highlight(booking.id);
      if (op === "INSERT" && isPresent && !wasPresent) {
        notify(`Nova reserva: ${booking.customerName}, ${timeOf(booking)}`);
      }
      if (wasPresent && !isPresent) {
        notify(`Reserva cancelada: ${booking.customerName}, ${timeOf(booking)}`);
      }
    };

    const onDelete = (id: string) => {
      eventSeq++;
      commit(applyBookingChange(bookingsNow.current, { type: "delete", id }, latest.current.range));
    };

    const onBookingMessage = (data: string) => {
      const mensagem = lerMensagem(data);
      if (!mensagem) return;
      if (mensagem.op === "DELETE") onDelete(mensagem.id);
      else if (mensagem.op === "INSERT" || mensagem.op === "UPDATE") void onUpsert(mensagem.id, mensagem.op);
    };

    // --- Stream SSE (EventSource controlado aqui) --------------------------------------------
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    /** Tentativas seguidas que falharam: alimenta o backoff. Zera no `ready`. */
    let retryAttempt = 0;

    const closeStream = () => {
      if (es) {
        es.close();
        es = null;
      }
    };
    const clearRetry = () => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const reopen = async () => {
      if (!active) return;
      let lido: Lido<AgendaBooking[]>;
      try {
        // Sessão primeiro: sem ela o stream nunca abre, e o 401 precisa virar login (não retry).
        lido = await buscarIntervalo(bookingsUrl, latest.current.range);
      } catch {
        scheduleRetry();
        return;
      }
      if (!active) return;
      if (lido.status === "unauthorized") return goToLogin();
      openStream();
    };

    const scheduleRetry = () => {
      if (!active || retryTimer) return;
      setConnection("reconnecting");
      const delay = nextRetryDelay(retryAttempt++, Math.random);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        void reopen();
      }, delay);
    };

    const openStream = () => {
      closeStream();
      const source = new EventSource(streamUrl);
      es = source;

      source.addEventListener("ready", () => {
        if (!active || es !== source) return;
        live = true;
        retryAttempt = 0;
        setConnection("live");
        // A lista pode ter ficado defasada antes do stream abrir ou durante a queda.
        void resync();
      });
      source.addEventListener("booking", (event) => {
        if (!active || es !== source) return;
        onBookingMessage((event as MessageEvent<string>).data);
      });
      source.onerror = () => {
        if (!active || es !== source) return;
        // Fecha e reabre com backoff: o navegador não reconecta sozinho (ver o cabeçalho do hook).
        live = false;
        closeStream();
        scheduleRetry();
      };
    };

    const reconnectNow = () => {
      if (!active || live) return;
      clearRetry();
      void reopen();
    };

    // --- Gatilhos: aba, rede e relógio -------------------------------------------------------
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void resync();
        reconnectNow();
      }
    };
    const onOnline = () => {
      void resync();
      reconnectNow();
    };
    const onOffline = () => {
      live = false;
      setConnection("reconnecting");
    };
    const pollTimer = setInterval(() => {
      if (active && live && document.visibilityState === "visible") void resync();
    }, PERIODIC_RESYNC_MS);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    openStream();

    return () => {
      active = false;
      clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      for (const timer of highlightTimers.values()) clearTimeout(timer);
      highlightTimers.clear();
      if (resyncTimer) {
        clearTimeout(resyncTimer);
        resyncTimer = null;
      }
      clearRetry();
      closeStream();
    };
    // initialBookings é lido só na montagem; o pai remonta ao mudar o intervalo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeFrom, rangeTo, router, streamUrl, bookingsUrl]);

  return { bookings, connection, freshIds, notices };
}
