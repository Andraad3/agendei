"use client";

import Link from "next/link";
import {
  buildWeekGrid,
  formatarMinutos,
  groupBookingsByLocalDay,
  resumoDaAgenda,
  utcToZonedParts,
  type AgendaBooking,
} from "@/lib/agenda";
import { useRealtimeBookings, type AgendaEndpoints, type AgendaNotice, type ConnectionState } from "./use-realtime-bookings";
import { Avatar, EmptyState, Lozenge, PageHeader, Card } from "@/components/ui";
import { CalendarDays, Radio, ChevronLeft, ChevronRight } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { colorFor, colorsForOrderedKeys } from "@/components/ui/avatar";
import { AcoesFalta } from "./acoes-falta";
import { useAgora } from "./use-agora";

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
  staffColors?: Record<string, string>;
  /** staff_id -> URL da foto (null: iniciais). Só o dono vê nomes de profissionais, então só ele tem fotos. */
  staffPhotos?: Record<string, string | null>;
  /**
   * `dono` mostra todos os profissionais do negócio. `profissional` mostra só a própria agenda:
   * sem o nome do profissional nos cartões e sem o resumo de profissionais.
   */
  visao?: "dono" | "profissional";
  /** Endpoints do tempo real (padrão: os do dono). O painel do profissional passa os dele. */
  endpoints?: AgendaEndpoints;
  /** Caminho da própria agenda, para os links de dia/semana e de navegação (padrão: /painel/agenda). */
  caminho?: string;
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
  staffColors = {},
  staffPhotos = {},
  visao = "dono",
  endpoints,
  caminho = "/painel/agenda",
}: AgendaViewProps) {
  const doProfissional = visao === "profissional";
  const { bookings, connection, freshIds, notices } = useRealtimeBookings({ timezone, range, initialBookings, endpoints });
  const groups = groupBookingsByLocalDay(bookings, timezone);
  const weekDays = buildWeekGrid(date);
  const staffColorMap = colorsForOrderedKeys(Object.keys(staffColors));

  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        title="Agenda"
        description={doProfissional ? "Seus atendimentos." : "Acompanhe os atendimentos e as reservas do seu negócio."}
        eyebrow="Planejamento"
        tone="blue"
        icon={CalendarDays}
      />
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <NavLink caminho={caminho} mode={mode} date={previousDate} label="Anterior" direction="previous" />
            <NavLink caminho={caminho} mode={mode} date={today} label="Hoje" />
            <NavLink caminho={caminho} mode={mode} date={nextDate} label="Próximo" direction="next" />
          </div>
          <div className="flex items-center gap-3">
            <ConnectionBadge state={connection} />
            <div className="flex rounded-sm border border-border bg-surface p-0.5 text-sm">
              <ViewLink caminho={caminho} mode="dia" current={mode} date={date} />
              <ViewLink caminho={caminho} mode="semana" current={mode} date={date} />
            </div>
          </div>
        </div>
        <h2 className="text-base font-semibold">
          {mode === "dia" ? formatDay(date) : `${formatShort(weekDays[0].date)} a ${formatShort(weekDays[6].date)}`}
        </h2>
      </header>

      <Notices notices={notices} />

      <SummaryCards bookings={bookings} timezone={timezone} mode={mode} comProfissionais={!doProfissional} />
      {Object.keys(staffColors).length > 0 && <ul aria-label="Legenda de profissionais" className="flex flex-wrap gap-3 text-xs text-muted">{Object.entries(staffColors).map(([id, name]) => <li key={id} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ backgroundColor: `var(--color-${staffColorMap.get(id)}-strong)` }} />{name}</li>)}</ul>}

      {mode === "dia" ? (
        <DayList
          bookings={groups.get(date) ?? []}
          timezone={timezone}
          freshIds={freshIds}
          staffColorMap={staffColorMap}
          staffPhotos={staffPhotos}
          mostrarProfissional={!doProfissional}
          podeMarcarFalta={!doProfissional}
        />
      ) : (
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7">
          {weekDays.map((day) => (
            <Card key={day.date} className={`min-w-0 p-3 ${day.date === today ? "border-blue-mid bg-blue-soft/40" : ""}`}>
              <p className={`mb-2 text-sm font-semibold ${day.date === today ? "text-blue-strong" : ""}`}>
                {capitalizeFirst(day.weekdayLabel)} <span className={`inline-grid size-6 place-items-center rounded-full font-normal ${day.date === today ? "bg-blue-strong text-white" : "text-subtle"}`}>{day.dayOfMonth}</span>
              </p>
              <DayList
                bookings={groups.get(day.date) ?? []}
                timezone={timezone}
                freshIds={freshIds}
                compact
                staffColorMap={staffColorMap}
                staffPhotos={staffPhotos}
                mostrarProfissional={!doProfissional}
                podeMarcarFalta={!doProfissional}
              />
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

function SummaryCards({
  bookings,
  timezone,
  mode,
  comProfissionais,
}: {
  bookings: AgendaBooking[];
  timezone: string;
  mode: AgendaViewMode;
  comProfissionais: boolean;
}) {
  const resumo = resumoDaAgenda(bookings, new Date());
  const periodo = mode === "semana" ? "Nesta semana" : "Neste dia";
  const cards = [
    { label: periodo, value: `${resumo.total} ${resumo.total === 1 ? "reserva" : "reservas"}`, color: "blue" },
    { label: "Tempo agendado", value: formatarMinutos(resumo.minutosAgendados), color: "purple" },
    ...(comProfissionais
      ? [{ label: "Profissionais com horário", value: String(resumo.profissionais), color: "orange" } as const]
      : []),
  ] as const;
  const classes = {
    blue: "border-blue-mid bg-blue-soft",
    purple: "border-purple-mid bg-purple-soft",
    orange: "border-orange-mid bg-orange-soft",
    green: "border-green-mid bg-green-soft",
  };
  const proxima = resumo.proxima;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <div key={card.label} className={`min-w-0 rounded-xl border p-4 ${classes[card.color]}`}>
          <p className="text-xs font-semibold text-muted">{card.label}</p>
          <p className="mt-1 text-lg font-semibold text-text">{card.value}</p>
        </div>
      ))}
      <div className={`min-w-0 rounded-xl border p-4 ${classes.green}`}>
        <p className="text-xs font-semibold text-muted">Próximo atendimento</p>
        <p className="mt-1 flex min-w-0 gap-1 text-lg font-semibold text-text">
          {proxima ? (
            <>
              <span className="shrink-0">{utcToZonedParts(new Date(proxima.start), timezone).time} ·</span>
              <span className="min-w-0 truncate">{proxima.customerName}</span>
            </>
          ) : (
            "Nenhum agendado"
          )}
        </p>
      </div>
    </div>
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
    <ul aria-label="Reservas" aria-live="polite" className="flex flex-col gap-2">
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
  staffColorMap,
  staffPhotos,
  mostrarProfissional,
  podeMarcarFalta,
}: {
  bookings: AgendaBooking[];
  timezone: string;
  freshIds: ReadonlySet<string>;
  compact?: boolean;
  staffColorMap: ReadonlyMap<string, string>;
  staffPhotos: Record<string, string | null>;
  mostrarProfissional: boolean;
  /** Dono: mostra "Marcar"/"Desfazer falta". Profissional: só o estado. */
  podeMarcarFalta: boolean;
}) {
  const agora = useAgora();
  if (bookings.length === 0) {
    if (compact) return <p className="text-xs text-subtle">Sem reservas</p>;
    return <EmptyState icon={<CalendarDays size={22}/>} title="Nenhuma reserva" description="Não há atendimentos neste período." />;
  }
  return (
    <ul aria-label="Reservas" className="flex flex-col gap-2">
      {bookings.map((booking) => {
        const start = utcToZonedParts(new Date(booking.start), timezone).time;
        const end = utcToZonedParts(new Date(booking.end), timezone).time;
        const fresh = freshIds.has(booking.id);
        const jaComecou = agora !== null && Date.parse(booking.start) <= agora;
        const mostrarAcao =
          podeMarcarFalta && (booking.status === "no_show" || (booking.status === "confirmed" && jaComecou));
        return (
          <li
            key={booking.id}
          className={`rounded-md border border-l-4 p-3 text-sm transition-[background-color,border-color,box-shadow] duration-1000 ease-out motion-reduce:transition-none ${
              fresh
                ? "border-success bg-success-bg shadow-[0_0_0_3px_rgba(34,160,107,0.25)]"
                : "border-border bg-surface"
            }`}
            style={{ borderLeftColor: `var(--color-${staffColorMap.get(booking.staffId) ?? colorFor(booking.staffId)}-strong)`, backgroundColor: `color-mix(in srgb, var(--color-${staffColorMap.get(booking.staffId) ?? colorFor(booking.staffId)}-soft) 45%, white)` }}
          >
            <p className={`${compact ? "whitespace-nowrap text-[13px]" : "text-base"} font-semibold tabular-nums text-primary`}>
              {start}–{end}
            </p>
            <p className={`font-medium ${compact ? "truncate" : ""}`}>{booking.customerName}</p>
            {compact ? null : <p className="text-zinc-600"><a href={`tel:${booking.customerPhone}`} className="underline-offset-2 hover:underline">{booking.customerPhone}</a></p>}
            <p className={`text-muted ${compact ? "truncate text-xs" : ""}`}>{booking.serviceName}</p>
            <p className={`mt-2 flex min-w-0 items-center gap-2 text-xs text-muted ${compact ? "text-[11px]" : ""}`}>
              {mostrarProfissional && (
                <>
                  <Avatar name={booking.staffName} colorKey={staffColorMap.get(booking.staffId) ?? booking.staffId} size={compact ? "sm" : "md"} src={staffPhotos[booking.staffId]} decorative />
                  <span className="min-w-0 truncate">{booking.staffName}</span>
                </>
              )}
              <EstadoDaReserva status={booking.status} compact={compact} />
            </p>
            {mostrarAcao && (booking.status === "confirmed" || booking.status === "no_show") && (
              <AcoesFalta reservaId={booking.id} status={booking.status} cliente={booking.customerName} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Estado da reserva com texto (não só cor). Confirmada: bolinha no modo compacto, rótulo no normal.
 * Concluída e falta sempre com rótulo, para o estado não depender de cor.
 */
function EstadoDaReserva({ status, compact }: { status: string; compact: boolean }) {
  if (status === "no_show") return <Lozenge tone="danger">FALTOU</Lozenge>;
  if (status === "completed") return <Lozenge tone="info">CONCLUÍDA</Lozenge>;
  if (compact) return <span aria-label="Confirmada" title="Confirmada" className="ml-auto size-2 shrink-0 rounded-full bg-success"/>;
  return <Lozenge tone="success">Confirmada</Lozenge>;
}

function NavLink({ caminho, mode, date, label, direction }: { caminho: string; mode: AgendaViewMode; date: string; label: string; direction?: "previous" | "next" }) {
  return (
    <ButtonLink href={`${caminho}?view=${mode === "dia" ? "dia" : "semana"}&date=${date}`} variant="default" className="min-h-8 px-2.5 text-xs">{direction === "previous" && <ChevronLeft size={15}/ >}{label}{direction === "next" && <ChevronRight size={15}/ >}</ButtonLink>
  );
}

function ViewLink({ caminho, mode, current, date }: { caminho: string; mode: AgendaViewMode; current: AgendaViewMode; date: string }) {
  const active = mode === current;
  return (
    <Link
      href={`${caminho}?view=${mode}&date=${date}`}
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
