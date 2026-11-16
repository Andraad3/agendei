import { Suspense } from "react";
import { connection } from "next/server";
import { AgendaView, type AgendaViewMode } from "@/components/agenda/agenda-view";
import { addDaysToLocalDate, isLocalDate, localDayRange, localWeekRange, utcToZonedParts } from "@/lib/agenda";
import { reservasDoProfissionalNoPeriodo } from "@/lib/profissional/agenda";
import { requireStaff } from "../_lib/guards";

const CAMINHO_AGENDA = "/profissional/agenda";

export default function MinhaAgendaPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  return (
    <Suspense fallback={null}>
      <MinhaAgenda searchParams={searchParams} />
    </Suspense>
  );
}

async function MinhaAgenda({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const { userId, vinculo } = await requireStaff();
  const params = await searchParams;

  // "Hoje" depende do relógio: só depois de entrar em request time.
  await connection();
  const today = utcToZonedParts(new Date(), vinculo.timezone).date;

  const mode: AgendaViewMode = params.view === "semana" ? "semana" : "dia";
  const date = params.date && isLocalDate(params.date) ? params.date : today;
  const range = mode === "semana" ? localWeekRange(date, vinculo.timezone) : localDayRange(date, vinculo.timezone);
  const rangeIso = { from: range.from.toISOString(), to: range.to.toISOString() };

  const bookings = await reservasDoProfissionalNoPeriodo(userId, rangeIso);

  const previousDate = mode === "semana" ? addDaysToLocalDate(date, -7) : addDaysToLocalDate(date, -1);
  const nextDate = mode === "semana" ? addDaysToLocalDate(date, 7) : addDaysToLocalDate(date, 1);
  const faixa = new URLSearchParams(rangeIso).toString();

  return (
    <AgendaView
      // Mudar o período remonta a view: a assinatura e a lista começam do zero.
      key={`${mode}:${rangeIso.from}`}
      businessId={vinculo.businessId}
      timezone={vinculo.timezone}
      mode={mode}
      date={date}
      today={today}
      previousDate={previousDate}
      nextDate={nextDate}
      range={rangeIso}
      initialBookings={bookings}
      serviceNames={{}}
      staffNames={{}}
      visao="profissional"
      caminho={CAMINHO_AGENDA}
      endpoints={{
        stream: `/api/profissional/agenda/stream?${faixa}`,
        bookings: "/api/profissional/agenda/bookings",
      }}
    />
  );
}
