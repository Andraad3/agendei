import "server-only";
import {
  computeAvailability,
  type BusyInterval,
  type Slot,
  type WorkingHoursInput,
} from "@/lib/availability";
import { withAnon } from "@/lib/db/client";
import { localDayBounds, localWeekday } from "@/lib/time";

/**
 * Busca no banco os dados do dia e chama `computeAvailability`.
 *
 * Roda como agendei_anon (página pública): só lê o que o papel anon tem grant e usa a
 * função `get_busy_intervals` (sem dados de cliente) para a agenda ocupada.
 */
export type GetAvailabilityParams = {
  businessId: string;
  serviceId: string;
  /** Um profissional específico, ou "any" para "qualquer profissional". */
  staffId: string | "any";
  /**
   * Remarcação: a reserva que está sendo movida não bloqueia o próprio horário,
   * igual à função reschedule_booking (que ignora a própria reserva no buffer).
   * Identificada pelo profissional atual e pelo início antigo.
   */
  ignorarReserva?: { staffId: string; inicio: string };
  /** Dia local do negócio, "YYYY-MM-DD". */
  date: string;
};

const MINUTE_MS = 60_000;

type LinhaNegocio = { id: string; timezone: string; min_notice_minutes: number; buffer_minutes: number };
type LinhaServico = { id: string; duration_minutes: number };
type LinhaProfissional = { id: string };
type LinhaExpediente = { staff_id: string; weekday: number; start_time: string; end_time: string };
type LinhaOcupacao = { staff_id: string; starts_at: Date; ends_at: Date; kind: string };

export async function getAvailability(params: GetAvailabilityParams): Promise<Slot[]> {
  const { businessId, serviceId, staffId, date, ignorarReserva } = params;

  return withAnon(async (tx) => {
    // Colunas explícitas: o anon tem grant de coluna em businesses e staff.
    const [negocio] = await tx<LinhaNegocio[]>`
      select id, timezone, min_notice_minutes, buffer_minutes
      from public.businesses
      where id = ${businessId}::uuid
      limit 1`;
    if (!negocio) return [];

    const [servico] = await tx<LinhaServico[]>`
      select id, duration_minutes
      from public.services
      where id = ${serviceId}::uuid and business_id = ${businessId}::uuid and active
      limit 1`;
    if (!servico) return [];

    // Profissionais ativos do negócio que fazem o serviço.
    const profissionais = await tx<LinhaProfissional[]>`
      select s.id
      from public.staff s
      join public.staff_services ss on ss.staff_id = s.id
      where ss.service_id = ${serviceId}::uuid
        and s.business_id = ${businessId}::uuid
        and s.active
      order by s.name, s.id`;
    let elegiveis = profissionais.map((s) => s.id);

    if (staffId !== "any") {
      if (!elegiveis.includes(staffId)) return [];
      elegiveis = [staffId];
    }
    if (elegiveis.length === 0) return [];

    const timezone = negocio.timezone;
    const weekday = localWeekday(date);

    const expedientes = await tx<LinhaExpediente[]>`
      select staff_id, weekday, start_time, end_time
      from public.working_hours
      where staff_id = any(${elegiveis}::uuid[]) and weekday = ${weekday}`;
    const workingHours: WorkingHoursInput[] = expedientes.map((r) => ({
      staffId: r.staff_id,
      weekday: r.weekday,
      start: r.start_time,
      end: r.end_time,
    }));

    // Faixa UTC do dia local, alargada: reservas e bloqueios que tocam um atendimento
    // do dia (com buffer e duração) entram na consulta.
    const { startMs, endMs } = localDayBounds(date, timezone);
    const bufferMs = negocio.buffer_minutes * MINUTE_MS;
    const fromMs = startMs - bufferMs;
    const toMs = endMs + (servico.duration_minutes + negocio.buffer_minutes) * MINUTE_MS;

    const ocupacao = await tx<LinhaOcupacao[]>`
      select staff_id, starts_at, ends_at, kind
      from public.get_busy_intervals(
        ${businessId}::uuid,
        ${new Date(fromMs).toISOString()}::timestamptz,
        ${new Date(toMs).toISOString()}::timestamptz)`;

    const elegiveisSet = new Set(elegiveis);
    const inicioIgnorado = ignorarReserva ? new Date(ignorarReserva.inicio).getTime() : null;
    const busy: BusyInterval[] = ocupacao
      .filter((r) => elegiveisSet.has(r.staff_id))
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
      durationMinutes: servico.duration_minutes,
      bufferMinutes: negocio.buffer_minutes,
      minNoticeMinutes: negocio.min_notice_minutes,
      now: new Date(),
      staffIds: elegiveis,
      workingHours,
      busy,
    });
  });
}
