import "server-only";
import {
  computeAvailability,
  type BusyInterval,
  type Slot,
  type WorkingHoursInput,
} from "@/lib/availability";
import { createPublicClient } from "@/lib/supabase/public";
import { localDayBounds, localWeekday } from "@/lib/time";

/**
 * Busca no banco os dados do dia e chama `computeAvailability` (T2).
 *
 * CONTRATO congelado pelo coordenador antes da fase 2. A T2 implementa; a T4 consome.
 * Usa o cliente público (anon): não exige login.
 */
export type GetAvailabilityParams = {
  businessId: string;
  serviceId: string;
  /** Um profissional específico, ou "any" para "qualquer profissional". */
  staffId: string | "any";
  /**
   * Remarcação (T7): a reserva que está sendo movida não bloqueia o próprio horário,
   * igual à RPC reschedule_booking (que ignora a própria reserva no buffer).
   * Identificada pelo profissional atual e pelo início antigo.
   */
  ignorarReserva?: { staffId: string; inicio: string };
  /** Dia local do negócio, "YYYY-MM-DD". */
  date: string;
};

const MINUTE_MS = 60_000;

export async function getAvailability(params: GetAvailabilityParams): Promise<Slot[]> {
  const { businessId, serviceId, staffId, date, ignorarReserva } = params;
  const db = createPublicClient();

  // Colunas explícitas: o anon não tem grant de select * em businesses/staff.
  const { data: business, error: bizError } = await db
    .from("businesses")
    .select("id, timezone, min_notice_minutes, buffer_minutes")
    .eq("id", businessId)
    .maybeSingle();
  if (bizError) throw new Error(`getAvailability: negócio: ${bizError.message}`);
  if (!business) return [];

  const { data: service, error: svcError } = await db
    .from("services")
    .select("id, duration_minutes")
    .eq("id", serviceId)
    .eq("business_id", businessId)
    .eq("active", true)
    .maybeSingle();
  if (svcError) throw new Error(`getAvailability: serviço: ${svcError.message}`);
  if (!service) return [];

  // Profissionais ativos que fazem o serviço.
  const { data: links, error: linksError } = await db
    .from("staff_services")
    .select("staff_id")
    .eq("service_id", serviceId);
  if (linksError) throw new Error(`getAvailability: vínculos: ${linksError.message}`);
  const linkedIds = (links ?? []).map((l) => l.staff_id);
  if (linkedIds.length === 0) return [];

  const { data: staffRows, error: staffError } = await db
    .from("staff")
    .select("id")
    .eq("business_id", businessId)
    .eq("active", true)
    .in("id", linkedIds)
    .order("name")
    .order("id");
  if (staffError) throw new Error(`getAvailability: profissionais: ${staffError.message}`);
  let eligible = (staffRows ?? []).map((s) => s.id);

  if (staffId !== "any") {
    if (!eligible.includes(staffId)) return [];
    eligible = [staffId];
  }
  if (eligible.length === 0) return [];

  const timezone = business.timezone;
  const weekday = localWeekday(date);

  const { data: hoursRows, error: hoursError } = await db
    .from("working_hours")
    .select("staff_id, weekday, start_time, end_time")
    .in("staff_id", eligible)
    .eq("weekday", weekday);
  if (hoursError) throw new Error(`getAvailability: horários: ${hoursError.message}`);
  const workingHours: WorkingHoursInput[] = (hoursRows ?? []).map((r) => ({
    staffId: r.staff_id,
    weekday: r.weekday,
    start: r.start_time,
    end: r.end_time,
  }));

  // Faixa UTC do dia local, alargada: reservas e bloqueios que tocam um atendimento
  // do dia (com buffer e duração) entram na consulta.
  const { startMs, endMs } = localDayBounds(date, timezone);
  const bufferMs = business.buffer_minutes * MINUTE_MS;
  const fromMs = startMs - bufferMs;
  const toMs = endMs + (service.duration_minutes + business.buffer_minutes) * MINUTE_MS;

  const { data: busyRows, error: busyError } = await db.rpc("get_busy_intervals", {
    p_business_id: businessId,
    p_from: new Date(fromMs).toISOString(),
    p_to: new Date(toMs).toISOString(),
  });
  if (busyError) throw new Error(`getAvailability: ocupação: ${busyError.message}`);

  const eligibleSet = new Set(eligible);
  const inicioIgnorado = ignorarReserva ? new Date(ignorarReserva.inicio).getTime() : null;
  const busy: BusyInterval[] = (busyRows ?? [])
    .filter((r) => eligibleSet.has(r.staff_id))
    .filter(
      (r) =>
        !(
          ignorarReserva &&
          r.kind === "booking" &&
          r.staff_id === ignorarReserva.staffId &&
          new Date(r.starts_at).getTime() === inicioIgnorado
        ),
    )
    .map((r) => ({
      staffId: r.staff_id,
      start: new Date(r.starts_at),
      end: new Date(r.ends_at),
      kind: r.kind === "booking" ? "booking" : "time_off",
    }));

  return computeAvailability({
    date,
    timezone,
    durationMinutes: service.duration_minutes,
    bufferMinutes: business.buffer_minutes,
    minNoticeMinutes: business.min_notice_minutes,
    now: new Date(),
    staffIds: eligible,
    workingHours,
    busy,
  });
}
