import { Suspense } from "react";
import { connection } from "next/server";
import { AgendaView, type AgendaViewMode } from "@/components/agenda/agenda-view";
import {
  addDaysToLocalDate,
  isLocalDate,
  localDayRange,
  localWeekRange,
  utcToZonedParts,
  type AgendaBooking,
} from "@/lib/agenda";
import { AGENDA_BOOKING_SELECT, toAgendaBooking, type AgendaBookingRow } from "@/lib/agenda-realtime";
import { createClient } from "@/lib/supabase/server";
import { requireBusiness } from "../_lib/guards";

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
  const business = await requireBusiness();
  const params = await searchParams;

  // "Hoje" depende do relógio: só depois de entrar em request time.
  await connection();
  const today = utcToZonedParts(new Date(), business.timezone).date;

  const mode: AgendaViewMode = params.view === "semana" ? "semana" : "dia";
  const date = params.date && isLocalDate(params.date) ? params.date : today;
  const range = mode === "semana" ? localWeekRange(date, business.timezone) : localDayRange(date, business.timezone);
  const rangeIso = { from: range.from.toISOString(), to: range.to.toISOString() };

  const supabase = await createClient();
  const [bookingsResult, servicesResult, staffResult] = await Promise.all([
    supabase
      .from("bookings")
      .select(AGENDA_BOOKING_SELECT)
      .eq("business_id", business.id)
      .eq("status", "confirmed")
      .overlaps("period", `[${rangeIso.from},${rangeIso.to})`),
    // Nomes para exibir as reservas que chegam pelo Realtime (que traz só os ids).
    supabase.from("services").select("id, name").eq("business_id", business.id),
    supabase.from("staff").select("id, name").eq("business_id", business.id),
  ]);
  if (bookingsResult.error) throw new Error(`Falha ao carregar a agenda: ${bookingsResult.error.message}`);
  if (servicesResult.error) throw new Error(`Falha ao carregar serviços: ${servicesResult.error.message}`);
  if (staffResult.error) throw new Error(`Falha ao carregar profissionais: ${staffResult.error.message}`);

  const bookings: AgendaBooking[] = [];
  for (const row of bookingsResult.data) {
    const booking = toAgendaBooking(row as AgendaBookingRow);
    if (booking) bookings.push(booking);
  }

  const serviceNames = Object.fromEntries(servicesResult.data.map((s) => [s.id, s.name]));
  const staffNames = Object.fromEntries(staffResult.data.map((s) => [s.id, s.name]));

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
    />
  );
}
