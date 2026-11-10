"use client";

import Link from "next/link";
import {
  buildWeekGrid,
  groupBookingsByLocalDay,
  utcToZonedParts,
  type AgendaBooking,
} from "@/lib/agenda";

export type AgendaViewMode = "dia" | "semana";

export type AgendaViewProps = {
  /** Usado pela T6 para assinar o Realtime filtrado por negócio. */
  businessId: string;
  timezone: string;
  range: { from: string; to: string };
  initialBookings: AgendaBooking[];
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
  initialBookings,
  mode,
  date,
  today,
  previousDate,
  nextDate,
}: AgendaViewProps) {
  const groups = groupBookingsByLocalDay(initialBookings, timezone);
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
          <div className="flex rounded-full border border-zinc-300 bg-white p-0.5 text-sm">
            <ViewLink mode="dia" current={mode} date={date} />
            <ViewLink mode="semana" current={mode} date={date} />
          </div>
        </div>
        <h2 className="text-base font-semibold capitalize">
          {mode === "dia" ? formatDay(date) : `${formatShort(weekDays[0].date)} a ${formatShort(weekDays[6].date)}`}
        </h2>
      </header>

      {mode === "dia" ? (
        <DayList bookings={groups.get(date) ?? []} timezone={timezone} />
      ) : (
        <div className="grid gap-3 md:grid-cols-7">
          {weekDays.map((day) => (
            <div key={day.date} className="rounded-xl border border-zinc-200 bg-white p-3">
              <p className="mb-2 text-sm font-semibold capitalize">
                {day.weekdayLabel} <span className="font-normal text-zinc-500">{day.dayOfMonth}</span>
              </p>
              <DayList bookings={groups.get(day.date) ?? []} timezone={timezone} compact />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function DayList({
  bookings,
  timezone,
  compact = false,
}: {
  bookings: AgendaBooking[];
  timezone: string;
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
        return (
          <li key={booking.id} className="rounded-lg border border-zinc-200 bg-white p-3 text-sm">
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
