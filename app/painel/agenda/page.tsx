import { Suspense } from "react";
import { connection } from "next/server";
import { AgendaView, type AgendaViewMode } from "@/components/agenda/agenda-view";
import {
  addDaysToLocalDate,
  isLocalDate,
  localDayRange,
  localWeekRange,
  utcToZonedParts,
} from "@/lib/agenda";
import { buscarCalendarioDaAgenda, buscarReservasDaFaixa } from "@/lib/painel/agenda";
import { requireNegocio } from "../_lib/guards";
import { urlDaFoto } from "@/lib/fotos/url";

export default function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <AgendaContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AgendaContent({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string }>;
}) {
  const { userId, business } = await requireNegocio();
  const params = await searchParams;

  // "Hoje" depende do relógio: só depois de entrar em request time.
  await connection();
  const agora = new Date();
  const today = utcToZonedParts(agora, business.timezone).date;

  const mode: AgendaViewMode = params.view === "semana" ? "semana" : "dia";
  const date = params.date && isLocalDate(params.date) ? params.date : today;
  const range = mode === "semana" ? localWeekRange(date, business.timezone) : localDayRange(date, business.timezone);
  const rangeIso = { from: range.from.toISOString(), to: range.to.toISOString() };

  const [bookings, { equipe, calendario }] = await Promise.all([
    buscarReservasDaFaixa(userId, business.id, range.from, range.to),
    buscarCalendarioDaAgenda(userId, business.id, range.from, range.to),
  ]);

  const previousDate = mode === "semana" ? addDaysToLocalDate(date, -7) : addDaysToLocalDate(date, -1);
  const nextDate = mode === "semana" ? addDaysToLocalDate(date, 7) : addDaysToLocalDate(date, 1);

  return (
    <AgendaView
      // Mudar o período remonta a view: a assinatura e a lista começam do zero.
      key={`${mode}:${rangeIso.from}`}
      timezone={business.timezone}
      mode={mode}
      date={date}
      today={today}
      initialNow={agora.getTime()}
      previousDate={previousDate}
      nextDate={nextDate}
      range={rangeIso}
      initialBookings={bookings}
      calendario={calendario}
      equipe={equipe.map(({ id, name, photo_key }) => ({ id, name, photo: urlDaFoto(photo_key) }))}
    />
  );
}
