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
import { buscarReservasDaFaixa, listarNomesDaAgenda } from "@/lib/painel/agenda";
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
  const today = utcToZonedParts(new Date(), business.timezone).date;

  const mode: AgendaViewMode = params.view === "semana" ? "semana" : "dia";
  const date = params.date && isLocalDate(params.date) ? params.date : today;
  const range = mode === "semana" ? localWeekRange(date, business.timezone) : localDayRange(date, business.timezone);
  const rangeIso = { from: range.from.toISOString(), to: range.to.toISOString() };

  const [bookings, nomes] = await Promise.all([
    buscarReservasDaFaixa(userId, business.id, range.from, range.to),
    // Nomes para exibir as reservas que chegam pelo Realtime (que traz só os ids).
    listarNomesDaAgenda(userId, business.id),
  ]);
  const serviceNames = Object.fromEntries(nomes.services.map((s) => [s.id, s.name]));
  const staffNames = Object.fromEntries(nomes.staff.map((s) => [s.id, s.name]));

  const previousDate = mode === "semana" ? addDaysToLocalDate(date, -7) : addDaysToLocalDate(date, -1);
  const nextDate = mode === "semana" ? addDaysToLocalDate(date, 7) : addDaysToLocalDate(date, 1);

  return (
    <AgendaView
      // Mudar o período remonta a view: a assinatura e a lista começam do zero.
      key={`${mode}:${rangeIso.from}`}
      businessId={business.id}
      timezone={business.timezone}
      mode={mode}
      date={date}
      today={today}
      previousDate={previousDate}
      nextDate={nextDate}
      range={rangeIso}
      initialBookings={bookings}
      serviceNames={serviceNames}
      staffNames={staffNames}
      staffColors={Object.fromEntries(nomes.staff.map((staff) => [staff.id, staff.name]))}
      staffPhotos={Object.fromEntries(nomes.staff.map((staff) => [staff.id, urlDaFoto(staff.photo_key)]))}
    />
  );
}
