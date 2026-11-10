"use client";

import { useEffect, useRef, useState } from "react";
import { utcToZonedParts, type AgendaBooking } from "@/lib/agenda";
import {
  AGENDA_BOOKING_SELECT,
  nextRetryDelay,
  applyBookingChange,
  realtimeRowToAgendaBooking,
  sortBookings,
  toAgendaBooking,
  type AgendaBookingRow,
  type InstantRange,
  type RealtimeBookingRow,
} from "@/lib/agenda-realtime";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/browser";

/** Tempo com o realce cheio. Depois disso, a cor esmaece em 1 s (classe `duration-1000`): ~5 s no total. */
export const HIGHLIGHT_MS = 4000;
/** Tempo que o aviso "Nova reserva" fica na tela. */
export const NOTICE_MS = 5000;
const MAX_NOTICES = 3;
const RESYNC_ATTEMPTS = 3;
/**
 * Ressincronização periódica (com a aba visível e o canal assinado). O Realtime pode deixar de
 * entregar eventos sem declarar queda (ex.: logo depois de reiniciar), e a agenda não pode ficar
 * defasada até o dono trocar de aba. Uma busca a cada 30 s é barata.
 */
const PERIODIC_RESYNC_MS = 30_000;

export type ConnectionState = "connecting" | "live" | "reconnecting";

export type AgendaNotice = { key: number; text: string };

export type UseRealtimeBookingsOptions = {
  businessId: string;
  timezone: string;
  range: InstantRange;
  initialBookings: AgendaBooking[];
  /** service_id -> nome, vindo do Server Component. */
  serviceNames: Readonly<Record<string, string>>;
  /** staff_id -> nome, vindo do Server Component. */
  staffNames: Readonly<Record<string, string>>;
};

/**
 * Sem sessão do dono, a consulta sairia sem JWT e o PostgREST a trataria como `anon` (sem permissão,
 * 401). Checa antes para falhar de forma previsível, e o retry da ressincronização cuida do resto.
 */
async function temSessao(supabase: ReturnType<typeof createClient>): Promise<boolean> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session !== null;
}

/** Busca as reservas confirmadas do intervalo com a mesma consulta do Server Component (o RLS limita ao dono). */
async function fetchAgendaBookings(businessId: string, range: InstantRange): Promise<AgendaBooking[]> {
  const supabase = createClient();
  if (!(await temSessao(supabase))) throw new Error("sem sessão do dono");
  const { data, error } = await supabase
    .from("bookings")
    .select(AGENDA_BOOKING_SELECT)
    .eq("business_id", businessId)
    .eq("status", "confirmed")
    .overlaps("period", `[${range.from},${range.to})`);
  if (error) throw new Error(error.message);
  const bookings: AgendaBooking[] = [];
  for (const row of data) {
    const booking = toAgendaBooking(row as AgendaBookingRow);
    if (booking) bookings.push(booking);
  }
  return sortBookings(bookings);
}

/** Busca uma reserva pelo id (usado quando o payload traz um id sem nome de serviço/profissional conhecido). */
async function fetchBookingById(id: string): Promise<AgendaBooking | null> {
  const supabase = createClient();
  if (!(await temSessao(supabase))) return null;
  const { data, error } = await supabase
    .from("bookings")
    .select(AGENDA_BOOKING_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  return toAgendaBooking(data as AgendaBookingRow);
}

/**
 * Mantém a lista de reservas do intervalo atualizada pelo Supabase Realtime (`postgres_changes`
 * em `public.bookings`, filtrado pelo negócio). Também ressincroniza com uma busca direta ao voltar
 * a aba, ao voltar a rede e ao o canal voltar para SUBSCRIBED.
 *
 * A assinatura é recriada quando `businessId` ou o intervalo mudam; o componente pai usa `key`
 * para reiniciar a lista nesses casos.
 */
export function useRealtimeBookings({
  businessId,
  timezone,
  range,
  initialBookings,
  serviceNames,
  staffNames,
}: UseRealtimeBookingsOptions) {
  const [bookings, setBookings] = useState<AgendaBooking[]>(initialBookings);
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(() => new Set());
  const [notices, setNotices] = useState<AgendaNotice[]>([]);

  // Valores atuais para os callbacks do canal, que não são recriados a cada render.
  const latest = useRef({ timezone, range, serviceNames, staffNames });
  useEffect(() => {
    latest.current = { timezone, range, serviceNames, staffNames };
  }, [timezone, range, serviceNames, staffNames]);

  const rangeFrom = range.from;
  const rangeTo = range.to;

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    let subscribed = false;
    /** Contador de eventos recebidos: se mudar durante uma busca, a busca pode estar defasada. */
    let eventSeq = 0;
    const bookingsNow: { current: AgendaBooking[] } = { current: initialBookings };
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const highlightTimers = new Map<string, ReturnType<typeof setTimeout>>();
    let noticeSeq = 0;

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
          const rows = await fetchAgendaBookings(businessId, latest.current.range);
          if (!active) return;
          // Um evento chegou durante a busca: a resposta pode não tê-lo, então busca de novo.
          if (eventSeq !== seqAtStart) continue;
          commit(rows);
          resyncAttempt = 0;
          if (subscribed) setConnection("live");
          return;
        }
      } catch {
        // A lista pode estar defasada: tenta de novo. O estado do canal (live/reconnecting) não muda aqui.
        scheduleResync();
      }
    };

    const onUpsert = async (eventType: "INSERT" | "UPDATE", row: RealtimeBookingRow) => {
      if (!active) return;
      eventSeq++;
      const confirmed = row.status === "confirmed";
      let booking = realtimeRowToAgendaBooking(row, latest.current);
      if (!booking) {
        booking = await fetchBookingById(row.id);
        if (!active) return;
        if (!booking) {
          // Não deu para montar a reserva: ressincroniza a lista inteira.
          void resync();
          return;
        }
      }
      const before = bookingsNow.current;
      const wasPresent = before.some((b) => b.id === booking.id);
      const next = applyBookingChange(before, { type: "upsert", booking, confirmed }, latest.current.range);
      commit(next);
      const isPresent = next.some((b) => b.id === booking.id);
      if (isPresent) highlight(booking.id);
      if (eventType === "INSERT" && isPresent && !wasPresent) {
        notify(`Nova reserva: ${booking.customerName}, ${timeOf(booking)}`);
      }
      if (wasPresent && !isPresent) {
        notify(`Reserva cancelada: ${booking.customerName}, ${timeOf(booking)}`);
      }
    };

    const onDelete = (id: string) => {
      if (!active) return;
      eventSeq++;
      commit(applyBookingChange(bookingsNow.current, { type: "delete", id }, latest.current.range));
    };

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
    const onOffline = () => setConnection("reconnecting");
    const pollTimer = setInterval(() => {
      if (active && subscribed && document.visibilityState === "visible") void resync();
    }, PERIODIC_RESYNC_MS);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const filter = `business_id=eq.${businessId}`;
    let channel: RealtimeChannel | null = null;
    /** Tentativas seguidas que falharam: alimenta o backoff. Zera ao assinar. */
    let channelAttempt = 0;
    let channelTimer: ReturnType<typeof setTimeout> | null = null;
    /** Cada tentativa de abrir o canal tem um número: a que terminar fora de ordem é descartada. */
    let startSeq = 0;

    const clearChannelTimer = () => {
      if (channelTimer) {
        clearTimeout(channelTimer);
        channelTimer = null;
      }
    };

    /** Remove o canal atual. Ele sai da referência antes, então o CLOSED dele é ignorado. */
    const dropChannel = () => {
      const atual = channel;
      channel = null;
      if (atual) void supabase.removeChannel(atual);
    };

    const scheduleChannelRetry = () => {
      if (!active || channelTimer) return;
      const delay = nextRetryDelay(channelAttempt++, Math.random);
      channelTimer = setTimeout(() => {
        channelTimer = null;
        void startChannel();
      }, delay);
    };

    const onChannelStatus = (canal: RealtimeChannel, status: string) => {
      if (!active || canal !== channel) return; // canal antigo ou já substituído
      if (status === "SUBSCRIBED") {
        subscribed = true;
        channelAttempt = 0;
        clearChannelTimer();
        setConnection("live");
        // A lista pode ter ficado defasada antes da assinatura ou durante a queda.
        void resync();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        subscribed = false;
        setConnection("reconnecting");
        dropChannel();
        scheduleChannelRetry();
      }
    };

    // O Realtime só entrega eventos do dono quando o canal leva o JWT do usuário. O supabase-js
    // só faz o setAuth em INITIAL_SESSION/TOKEN_REFRESHED, e o canal pode entrar antes disso (como
    // anon). Por isso autenticamos antes de assinar e nunca assinamos sem sessão. Cada tentativa
    // renova o token, porque ele pode ter girado enquanto o canal estava fora.
    const startChannel = async () => {
      if (!active) return;
      const seq = ++startSeq;
      clearChannelTimer();
      dropChannel(); // nunca dois canais ao mesmo tempo
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active || seq !== startSeq) return;
      if (!session) {
        setConnection("reconnecting");
        scheduleChannelRetry();
        return;
      }
      await supabase.realtime.setAuth(session.access_token);
      if (!active || seq !== startSeq) return;

    // INSERT e UPDATE filtram pelo negócio. DELETE NÃO leva filtro: o Realtime rejeita filtro em
    // DELETE ("invalid column for filter business_id"), e a assinatura inteira falha. Sem filtro,
    // o evento traz só o `old` (com RLS, só linhas do próprio dono chegam); aplicamos pelo `id`,
    // e um id desconhecido na lista é no-op.
      const canal = supabase
        .channel(`agenda-bookings:${businessId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "bookings", filter },
          (payload) => void onUpsert("INSERT", payload.new as unknown as RealtimeBookingRow),
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "bookings", filter },
          (payload) => void onUpsert("UPDATE", payload.new as unknown as RealtimeBookingRow),
        )
        .on(
          "postgres_changes",
          { event: "DELETE", schema: "public", table: "bookings" },
          (payload) => onDelete((payload.old as { id: string }).id),
        );
      channel = canal;
      canal.subscribe((status) => onChannelStatus(canal, status));
    };

    /** Tentativa imediata (volta da rede ou da aba) quando o canal não está assinado. */
    const reconnectNow = () => {
      if (!active || subscribed) return;
      void startChannel();
    };

    // Token renovado: atualiza o Realtime (sem isso, o canal segue com o token antigo e para de entregar).
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "TOKEN_REFRESHED" && session) {
        void supabase.realtime.setAuth(session.access_token);
      } else if (event === "SIGNED_OUT") {
        subscribed = false;
        clearChannelTimer();
        dropChannel();
        setConnection("reconnecting");
      }
    });

    void startChannel();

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
      authListener.subscription.unsubscribe();
      clearChannelTimer();
      if (resyncTimer) {
        clearTimeout(resyncTimer);
        resyncTimer = null;
      }
      dropChannel();
    };
    // initialBookings e os mapas de nomes são lidos só na montagem; o pai remonta ao mudar o intervalo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId, rangeFrom, rangeTo]);

  return { bookings, connection, freshIds, notices };
}
