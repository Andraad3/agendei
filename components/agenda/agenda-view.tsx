"use client";

import Link from "next/link";
import {
  buildWeekGrid,
  groupBookingsByLocalDay,
  utcToZonedParts,
  type AgendaBooking,
} from "@/lib/agenda";
import { useRealtimeBookings, type AgendaNotice, type ConnectionState } from "./use-realtime-bookings";
import { Avatar, EmptyState, Lozenge, PageHeader, Card } from "@/components/ui";
import { CalendarDays, Radio, ChevronLeft, ChevronRight } from "lucide-react";
import { ButtonLink } from "@/components/ui";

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
      <PageHeader title="Agenda" description="Acompanhe os atendimentos e as reservas do seu negócio." eyebrow="Planejamento" />
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <NavLink mode={mode} date={previousDate} label="Anterior" direction="previous" />
            <NavLink mode={mode} date={today} label="Hoje" />
            <NavLink mode={mode} date={nextDate} label="Próximo" direction="next" />
          </div>
          <div className="flex items-center gap-3">
            <ConnectionBadge state={connection} />
            <div className="flex rounded-sm border border-border bg-surface p-0.5 text-sm">
              <ViewLink mode="dia" current={mode} date={date} />
              <ViewLink mode="semana" current={mode} date={date} />
            </div>
          </div>
        </div>
        <h2 className="text-base font-semibold">
          {mode === "dia" ? formatDay(date) : `${formatShort(weekDays[0].date)} a ${formatShort(weekDays[6].date)}`}
        </h2>
      </header>

      <Notices notices={notices} />

      {mode === "dia" ? (
        <DayList bookings={groups.get(date) ?? []} timezone={timezone} freshIds={freshIds} />
      ) : (
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7">
          {weekDays.map((day) => (
            <Card key={day.date} className="min-w-0 p-3">
              <p className="mb-2 text-sm font-semibold">
                {capitalizeFirst(day.weekdayLabel)} <span className="font-normal text-subtle">{day.dayOfMonth}</span>
              </p>
              <DayList
                bookings={groups.get(day.date) ?? []}
                timezone={timezone}
                freshIds={freshIds}
                compact
              />
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

function ConnectionBadge({ state }: { state: ConnectionState }) {
  const live = state === "live";
  const label = state === "live" ? "AO VIVO" : state === "connecting" ? "CONECTANDO…" : "RECONECTANDO…";
  return <span role="status"><Lozenge tone={live ? "success" : "warning"}><Radio size={12}/>{label}</Lozenge></span>;
}

function Notices({ notices }: { notices: AgendaNotice[] }) {
  if (notices.length === 0) return null;
  return (
    <ul aria-live="polite" className="flex flex-col gap-2">
      {notices.map((notice) => (
        <li
          key={notice.key}
          className="rounded-md border border-success bg-success-bg px-3 py-2 text-sm text-text"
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
    if (compact) return <p className="text-xs text-subtle">Sem reservas</p>;
    return <EmptyState icon={<CalendarDays size={22}/>} title="Nenhuma reserva" description="Não há atendimentos neste período." />;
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
            className={`rounded-md border p-3 text-sm transition-[background-color,border-color,box-shadow] duration-1000 ease-out motion-reduce:transition-none ${
              fresh
                ? "border-success bg-success-bg shadow-[0_0_0_3px_rgba(34,160,107,0.25)]"
                : "border-border bg-surface"
            }`}
          >
            <p className={`${compact ? "whitespace-nowrap text-[13px]" : "text-base"} font-semibold tabular-nums text-primary`}>
              {start}–{end}
            </p>
            <p className={`font-medium ${compact ? "truncate" : ""}`}>{booking.customerName}</p>
            {compact ? null : <p className="text-zinc-600">{booking.customerPhone}</p>}
            <p className={`text-muted ${compact ? "truncate text-xs" : ""}`}>{booking.serviceName}</p>
            <p className={`mt-2 flex min-w-0 items-center gap-2 text-xs text-muted ${compact ? "text-[11px]" : ""}`}><Avatar name={booking.staffName} size={compact ? "sm" : "md"}/><span className="min-w-0 truncate">{booking.staffName}</span>{compact ? <span aria-label="Confirmada" title="Confirmada" className="ml-auto size-2 shrink-0 rounded-full bg-success"/> : <Lozenge tone="success">Confirmada</Lozenge>}</p>
          </li>
        );
      })}
    </ul>
  );
}

function NavLink({ mode, date, label, direction }: { mode: AgendaViewMode; date: string; label: string; direction?: "previous" | "next" }) {
  return (
    <ButtonLink href={`/painel/agenda?view=${mode === "dia" ? "dia" : "semana"}&date=${date}`} variant="default" className="min-h-8 px-2.5 text-xs">{direction === "previous" && <ChevronLeft size={15}/ >}{label}{direction === "next" && <ChevronRight size={15}/ >}</ButtonLink>
  );
}

function ViewLink({ mode, current, date }: { mode: AgendaViewMode; current: AgendaViewMode; date: string }) {
  const active = mode === current;
  return (
    <Link
      href={`/painel/agenda?view=${mode}&date=${date}`}
      aria-current={active ? "page" : undefined}
      className={`rounded-sm px-3 py-1 capitalize ${active ? "bg-selected font-semibold text-primary" : "text-muted hover:bg-hover"}`}
    >
      {mode}
    </Link>
  );
}

function formatDay(date: string) {
  return capitalizeFirst(PT_BR_LONG_DAY.format(new Date(`${date}T12:00:00Z`)));
}
function capitalizeFirst(value: string) { return value.charAt(0).toLocaleUpperCase("pt-BR") + value.slice(1); }

function formatShort(date: string) {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}
