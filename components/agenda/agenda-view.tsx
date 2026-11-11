"use client";

import Link from "next/link";
import {
  buildWeekGrid,
  groupBookingsByLocalDay,
  utcToZonedParts,
  type AgendaBooking,
} from "@/lib/agenda";
import { useRealtimeBookings, type AgendaNotice, type ConnectionState } from "./use-realtime-bookings";

export type AgendaViewMode = "dia" | "semana";

export type AgendaViewProps = {
  /**
   * Negócio do dono. Não é usado pelo tempo real: o stream e as leituras resolvem o negócio pela
   * sessão (nunca por parâmetro do cliente). Mantido na prop por compatibilidade com a página.
   */
  businessId: string;
  timezone: string;
  range: { from: string; to: string };
  initialBookings: AgendaBooking[];
  /**
   * service_id -> nome. Não é usado pelo tempo real: a reserva que chega é buscada pelo id e vem
   * com o nome. Mantido na prop por compatibilidade com a página.
   */
  serviceNames: Record<string, string>;
  /** staff_id -> nome. Mesmo caso de `serviceNames`. */
  staffNames: Record<string, string>;
  mode: AgendaViewMode;
  /** Dia local em foco ("YYYY-MM-DD"). */
  date: string;
  today: string;
  previousDate: string;
  nextDate: string;
};

const PT_BR_LONG_DAY = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long" });

export function AgendaView({
  timezone,
  range,
  initialBookings,
  mode,
  date,
  today,
  previousDate,
  nextDate,
}: AgendaViewProps) {
  const { bookings, connection, freshIds, notices } = useRealtimeBookings({ timezone, range, initialBookings });
  const groups = groupBookingsByLocalDay(bookings, timezone);
  const weekDays = buildWeekGrid(date);

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <NavLink mode={mode} date={previousDate} label="← Anterior" />
            <NavLink mode={mode} date={today} label="Hoje" />
            <NavLink mode={mode} date={nextDate} label="Próximo →" />
          </div>
          <div className="flex items-center gap-3">
            <ConnectionBadge state={connection} />
            <div className="flex rounded-full border border-zinc-300 bg-white p-0.5 text-sm">
              <ViewLink mode="dia" current={mode} date={date} />
              <ViewLink mode="semana" current={mode} date={date} />
            </div>
          </div>
        </div>
        <h2 className="text-base font-semibold capitalize">
          {mode === "dia" ? formatDay(date) : `${formatShort(weekDays[0].date)} a ${formatShort(weekDays[6].date)}`}
        </h2>
      </header>

      <Notices notices={notices} />

      {mode === "dia" ? (
        <DayList bookings={groups.get(date) ?? []} timezone={timezone} freshIds={freshIds} />
      ) : (
        <div className="grid gap-3 md:grid-cols-7">
          {weekDays.map((day) => (
            <div key={day.date} className="rounded-xl border border-zinc-200 bg-white p-3">
              <p className="mb-2 text-sm font-semibold capitalize">
                {day.weekdayLabel} <span className="font-normal text-zinc-500">{day.dayOfMonth}</span>
              </p>
              <DayList
                bookings={groups.get(day.date) ?? []}
                timezone={timezone}
                freshIds={freshIds}
                compact
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function ConnectionBadge({ state }: { state: ConnectionState }) {
  const live = state === "live";
  const label = state === "live" ? "ao vivo" : state === "connecting" ? "conectando…" : "reconectando…";
  return (
    <span role="status" className="inline-flex items-center gap-1.5 text-xs text-zinc-600">
      <span
        aria-hidden
        className={`size-2 rounded-full ${live ? "bg-emerald-500" : "bg-amber-500 motion-safe:animate-pulse"}`}
      />
      {label}
    </span>
  );
}

function Notices({ notices }: { notices: AgendaNotice[] }) {
  if (notices.length === 0) return null;
  return (
    <ul aria-live="polite" className="flex flex-col gap-2">
      {notices.map((notice) => (
        <li
          key={notice.key}
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
        >
          {notice.text}
        </li>
      ))}
    </ul>
  );
}

function DayList({
  bookings,
  timezone,
  freshIds,
  compact = false,
}: {
  bookings: AgendaBooking[];
  timezone: string;
  freshIds: ReadonlySet<string>;
  compact?: boolean;
}) {
  if (bookings.length === 0) {
    return <p className="text-sm text-zinc-500">Nenhuma reserva.</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {bookings.map((booking) => {
        const start = utcToZonedParts(new Date(booking.start), timezone).time;
        const end = utcToZonedParts(new Date(booking.end), timezone).time;
        const fresh = freshIds.has(booking.id);
        return (
          <li
            key={booking.id}
            className={`rounded-lg border p-3 text-sm transition-[background-color,border-color,box-shadow] duration-1000 ease-out motion-reduce:transition-none ${
              fresh
                ? "border-emerald-400 bg-emerald-50 shadow-[0_0_0_3px_rgba(16,185,129,0.35)]"
                : "border-zinc-200 bg-white"
            }`}
          >
            <p className="font-semibold tabular-nums">
              {start} – {end}
            </p>
            <p className="font-medium">{booking.customerName}</p>
            {compact ? null : <p className="text-zinc-600">{booking.customerPhone}</p>}
            <p className="text-zinc-600">
              {booking.serviceName} · {booking.staffName}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function NavLink({ mode, date, label }: { mode: AgendaViewMode; date: string; label: string }) {
  return (
    <Link
      href={`/painel/agenda?view=${mode === "dia" ? "dia" : "semana"}&date=${date}`}
      className="rounded-full border border-zinc-300 bg-white px-3 py-1.5 text-sm hover:bg-zinc-100"
    >
      {label}
    </Link>
  );
}

function ViewLink({ mode, current, date }: { mode: AgendaViewMode; current: AgendaViewMode; date: string }) {
  const active = mode === current;
  return (
    <Link
      href={`/painel/agenda?view=${mode}&date=${date}`}
      aria-current={active ? "page" : undefined}
      className={`rounded-full px-3 py-1 capitalize ${active ? "bg-zinc-900 text-white" : "text-zinc-700"}`}
    >
      {mode}
    </Link>
  );
}

function formatDay(date: string) {
  return PT_BR_LONG_DAY.format(new Date(`${date}T12:00:00Z`));
}

function formatShort(date: string) {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}
