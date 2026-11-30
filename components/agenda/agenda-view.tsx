"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Badge, Button, ButtonLink, Dialog, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import { buildWeekGrid, formatarMinutos, isLocalDate, resumoDaAgenda, utcToZonedParts, type AgendaBooking } from "@/lib/agenda";
import type { CalendarioDaAgenda } from "@/lib/agenda-grade";
import { AgendaGrade, EstadoDaReserva, type PessoaDaAgenda } from "./agenda-grade";
import { useRealtimeBookings, type AgendaEndpoints, type AgendaNotice, type ConnectionState } from "./use-realtime-bookings";
import { AcoesFalta } from "./acoes-falta";
import { useAgora } from "./use-agora";

export type AgendaViewMode = "dia" | "semana";

export type AgendaViewProps = {
  timezone: string;
  range: { from: string; to: string };
  initialBookings: AgendaBooking[];
  calendario: CalendarioDaAgenda;
  equipe: PessoaDaAgenda[];
  visao?: "dono" | "profissional";
  endpoints?: AgendaEndpoints;
  caminho?: string;
  mode: AgendaViewMode;
  date: string;
  today: string;
  previousDate: string;
  nextDate: string;
  initialNow: number;
};

const DIA_LONGO = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const DIA_CURTO = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" });

export function AgendaView({
  timezone, range, initialBookings, calendario, equipe, visao = "dono", endpoints,
  caminho = "/painel/agenda", mode, date, today, previousDate, nextDate, initialNow,
}: AgendaViewProps) {
  const router = useRouter();
  const week = buildWeekGrid(date);
  const { bookings, connection, freshIds, notices } = useRealtimeBookings({ timezone, range, initialBookings, endpoints });
  const [selecao, setSelecao] = useState<string | null>(null);
  const [pessoaMovel, setPessoaMovel] = useState("");
  const reserva = bookings.find((booking) => booking.id === selecao);
  const agora = useAgora() ?? initialNow;
  const instante = new Date(agora);
  const horarioAtual = utcToZonedParts(instante, timezone);
  const resumo = resumoDaAgenda(bookings, instante);
  const equipeVisivel = equipe.filter(({ id }) => calendario[id] || bookings.some((booking) => booking.staffId === id));
  // No celular a Dia mostra um profissional por vez: começa pelo primeiro que tem reservas no período.
  const pessoaPadrao = equipeVisivel.find(({ id }) => bookings.some((booking) => booking.staffId === id))?.id ?? equipeVisivel[0]?.id ?? "";
  const href = (view: AgendaViewMode, dia: string) => `${caminho}?view=${view}&date=${dia}`;
  const periodo = mode === "dia" ? formatarDia(date) : `${formatarDia(week[0].date, DIA_CURTO)} a ${formatarDia(week[6].date, DIA_CURTO)}`;

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader title="Agenda" />
        <ConnectionBadge state={connection} />
      </div>

      <div className="rounded-xl border border-border bg-surface p-2 sm:p-3">
        <nav aria-label="Navegação da agenda" className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <ButtonLink href={href(mode, previousDate)} aria-label="Anterior" title="Anterior" variant="default" size="icon">
              <ChevronLeft size={17} aria-hidden />
            </ButtonLink>
            <ButtonLink href={href(mode, today)} variant="default">Hoje</ButtonLink>
            <ButtonLink href={href(mode, nextDate)} aria-label="Próximo" title="Próximo" variant="default" size="icon">
              <ChevronRight size={17} aria-hidden />
            </ButtonLink>
          </div>
          <Input key={date} type="date" aria-label="Data da agenda" defaultValue={date} fullWidth={false}
            className="min-w-0 max-w-full"
            onChange={(event) => {
              const valor = event.currentTarget.value;
              if (isLocalDate(valor)) router.push(href(mode, valor));
            }}
          />
          <div className="flex gap-0.5 rounded-md bg-hover p-0.5 sm:ml-auto" aria-label="Visualização">
            {(["dia", "semana"] as const).map((view) => (
              <Link key={view} href={href(view, date)} aria-current={view === mode ? "page" : undefined}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm px-3 text-sm font-medium sm:min-h-8 ${view === mode ? "bg-surface text-primary shadow-sm" : "text-muted hover:text-text"}`}>
                {view === "dia" ? "Dia" : "Semana"}
              </Link>
            ))}
          </div>
        </nav>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 border-b border-border pb-3">
        <h2 className="text-lg font-semibold text-text first-letter:uppercase">{periodo}</h2>
        <ul aria-label="Números do período" className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-muted">
          <li><strong className="font-semibold tabular-nums text-text">{resumo.total}</strong> {resumo.total === 1 ? "reserva" : "reservas"}</li>
          <li><strong className="font-semibold tabular-nums text-text">{formatarMinutos(resumo.minutosAgendados)}</strong> agendados</li>
          {visao === "dono" && <li><strong className="font-semibold tabular-nums text-text">{resumo.profissionais}</strong> {resumo.profissionais === 1 ? "profissional" : "profissionais"}</li>}
          {Date.parse(range.to) > agora && (
            <li>Próximo atendimento <strong className="font-semibold text-text">
              {resumo.proxima ? `${utcToZonedParts(new Date(resumo.proxima.start), timezone).time} · ${resumo.proxima.customerName}` : "—"}
            </strong></li>
          )}
        </ul>
      </div>

      <Notices notices={notices} />

      {mode === "semana" && (
        <Select aria-label="Dia da semana" className="lg:hidden" value={date}
          onChange={(event) => router.push(href(mode, event.currentTarget.value), { scroll: false })}>
          {week.map((day) => <option key={day.date} value={day.date}>{formatarDia(day.date)}</option>)}
        </Select>
      )}
      {mode === "dia" && equipeVisivel.length > 1 && (
        <Select aria-label="Profissional" className="lg:hidden"
          value={equipeVisivel.some(({ id }) => id === pessoaMovel) ? pessoaMovel : pessoaPadrao}
          onChange={(event) => setPessoaMovel(event.currentTarget.value)}>
          {equipeVisivel.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </Select>
      )}

      {equipeVisivel.length ? (
        <AgendaGrade
          mode={mode} date={date} today={horarioAtual.date} horaAtual={horarioAtual.time}
          timezone={timezone} equipe={equipeVisivel} calendario={calendario} bookings={bookings}
          pessoaMovel={equipeVisivel.some(({ id }) => id === pessoaMovel) ? pessoaMovel : pessoaPadrao}
          freshIds={freshIds} mostrarProfissional={visao === "dono"} onSelect={setSelecao}
        />
      ) : <EmptyState icon={<CalendarDays size={22} />} title="Nenhum profissional na agenda" description="Cadastre um profissional para visualizar os horários." />}

      <Dialog open={!!reserva} onClose={() => setSelecao(null)} titulo={reserva?.customerName ?? "Reserva"}
        descricao={reserva?.serviceName} rodape={<Button onClick={() => setSelecao(null)} variant="default">Fechar</Button>}>
        {reserva && (
          <DetalhesDaReserva key={reserva.id} reserva={reserva} timezone={timezone} agora={agora} mostrarProfissional={visao === "dono"} />
        )}
      </Dialog>
    </section>
  );
}

function DetalhesDaReserva({ reserva, timezone, agora, mostrarProfissional }: {
  reserva: AgendaBooking; timezone: string; agora: number; mostrarProfissional: boolean;
}) {
  const inicio = utcToZonedParts(new Date(reserva.start), timezone);
  const fim = utcToZonedParts(new Date(reserva.end), timezone);
  const falta = reserva.status === "no_show" || (reserva.status === "confirmed" && Date.parse(reserva.start) <= agora);
  return (
    <>
      <dl className="grid gap-x-4 gap-y-2 text-sm [grid-template-columns:auto_1fr] [&_dt]:text-muted">
        <dt>Horário</dt><dd>{formatarDia(inicio.date)}, {inicio.time}–{inicio.date === fim.date ? fim.time : `${formatarDia(fim.date)}, ${fim.time}`}</dd>
        {mostrarProfissional && <><dt>Profissional</dt><dd>{reserva.staffName}</dd></>}
        <dt>Telefone</dt><dd><a href={`tel:${reserva.customerPhone}`} className="inline-flex min-h-11 items-center text-primary underline sm:min-h-0">{reserva.customerPhone}</a></dd>
        <dt>Status</dt><dd><EstadoDaReserva status={reserva.status} /></dd>
      </dl>
      {mostrarProfissional && falta && (reserva.status === "confirmed" || reserva.status === "no_show") && (
        <AcoesFalta reservaId={reserva.id} status={reserva.status} cliente={reserva.customerName} />
      )}
    </>
  );
}

function ConnectionBadge({ state }: { state: ConnectionState }) {
  const live = state === "live";
  const label = live ? "ao vivo" : state === "connecting" ? "Conectando…" : "Reconectando…";
  return (
    <span role="status">
      <Badge tone={live ? "success" : "warning"}>
        <span className="inline-flex items-center gap-1.5">
          <span className="relative inline-flex size-2 shrink-0" aria-hidden>
            {live && <span className="absolute inset-0 rounded-full bg-current opacity-40 motion-safe:animate-ping" />}
            <span className="size-2 rounded-full bg-current" />
          </span>
          {label}
        </span>
      </Badge>
    </span>
  );
}

function Notices({ notices }: { notices: AgendaNotice[] }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-20 flex flex-col items-end gap-2">
      {notices.map((notice) => <p key={notice.key} className="rounded-md border border-border bg-surface px-3 py-2 text-sm text-text shadow-sm">{notice.text}</p>)}
    </div>
  );
}

function formatarDia(date: string, formatter = DIA_LONGO) {
  return formatter.format(new Date(`${date}T12:00:00Z`));
}
