import { Suspense } from "react";
import { connection } from "next/server";
import { AgendaView, type AgendaViewMode } from "@/components/agenda/agenda-view";
import {
  addDaysToLocalDate,
  isLocalDate,
  localDayRange,
  localWeekRange,
  utcToZonedParts,
  parseTstzRange,
  type AgendaBooking,
} from "@/lib/agenda";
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

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, period, customer_name, customer_phone, services(name), staff(name)",
    )
    .eq("business_id", business.id)
    .eq("status", "confirmed")
    .overlaps("period", `[${range.from.toISOString()},${range.to.toISOString()})`);
  if (error) throw new Error(`Falha ao carregar a agenda: ${error.message}`);

  const bookings: AgendaBooking[] = [];
  for (const row of data) {
    const parsed = parseTstzRange(String(row.period));
    if (!parsed) continue;
    bookings.push({
      id: row.id,
      start: parsed.start.toISOString(),
      end: parsed.end.toISOString(),
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      serviceName: row.services?.name ?? "Serviço",
      staffName: row.staff?.name ?? "Profissional",
    });
  }

  const previousDate = mode === "semana" ? addDaysToLocalDate(date, -7) : addDaysToLocalDate(date, -1);
  const nextDate = mode === "semana" ? addDaysToLocalDate(date, 7) : addDaysToLocalDate(date, 1);

  return (
    <AgendaView
      businessId={business.id}
      timezone={business.timezone}
      mode={mode}
      date={date}
      today={today}
      previousDate={previousDate}
      nextDate={nextDate}
      range={{ from: range.from.toISOString(), to: range.to.toISOString() }}
      initialBookings={bookings}
    />
  );
}
