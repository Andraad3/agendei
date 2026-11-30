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
  const [dia] = await getAvailabilityByDay(params, [params.date]);
  return dia.slots;
}

export async function getAvailabilityByDay(
  params: Omit<GetAvailabilityParams, "date">,
  dates: readonly string[],
): Promise<{ dia: string; slots: Slot[]; fechado: boolean }[]> {
  const { businessId, serviceId, staffId, ignorarReserva } = params;
  const fechados = () => dates.map((dia) => ({ dia, slots: [], fechado: true }));
  if (!dates.length) return [];

  return withAnon(async (tx) => {
    // Colunas explícitas: o anon tem grant de coluna em businesses e staff.
    const [negocio] = await tx<LinhaNegocio[]>`
      select id, timezone, min_notice_minutes, buffer_minutes
      from public.businesses
      where id = ${businessId}::uuid
      limit 1`;
    if (!negocio) return fechados();

    const [servico] = await tx<LinhaServico[]>`
      select id, duration_minutes
      from public.services
      where id = ${serviceId}::uuid and business_id = ${businessId}::uuid and active
      limit 1`;
    if (!servico) return fechados();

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
      if (!elegiveis.includes(staffId)) return fechados();
      elegiveis = [staffId];
    }
    if (elegiveis.length === 0) return fechados();

    const timezone = negocio.timezone;

    const expedientes = await tx<LinhaExpediente[]>`
      select staff_id, weekday, start_time, end_time
      from public.working_hours
      where staff_id = any(${elegiveis}::uuid[])`;
    const workingHours: WorkingHoursInput[] = expedientes.map((r) => ({
      staffId: r.staff_id,
      weekday: r.weekday,
      start: r.start_time,
      end: r.end_time,
    }));

    const bufferMs = negocio.buffer_minutes * MINUTE_MS;
    const duracaoMs = servico.duration_minutes * MINUTE_MS;
    const dias = dates.map((dia) => ({
      dia,
      ...localDayBounds(dia, timezone),
      fechado: !workingHours.some((horario) => horario.weekday === localWeekday(dia)),
    }));
    const resultado: Awaited<ReturnType<typeof getAvailabilityByDay>> = [];
    const now = new Date();
    const elegiveisSet = new Set(elegiveis);
    const inicioIgnorado = ignorarReserva ? new Date(ignorarReserva.inicio).getTime() : null;

    // Consulta a ocupação em blocos. A RPC limita cada intervalo a oito dias.
    const limiteMs = 8 * 86_400_000;
    for (let i = 0; i < dias.length;) {
      const fromMs = dias[i].startMs - bufferMs;
      let fim = i + 1;
      while (fim < dias.length && dias[fim].endMs + duracaoMs + bufferMs - fromMs <= limiteMs) {
        fim++;
      }
      const toMs = dias[fim - 1].endMs + duracaoMs + bufferMs;
      const ocupacao = await tx<LinhaOcupacao[]>`
        select staff_id, starts_at, ends_at, kind
        from public.get_busy_intervals(
          ${businessId}::uuid,
          ${new Date(fromMs).toISOString()}::timestamptz,
          ${new Date(toMs).toISOString()}::timestamptz)`;

      const busy: BusyInterval[] = ocupacao
        .filter((r) => elegiveisSet.has(r.staff_id))
        .filter((r) => !(
          ignorarReserva &&
          r.kind === "booking" &&
          r.staff_id === ignorarReserva.staffId &&
          new Date(r.starts_at).getTime() === inicioIgnorado
        ))
        .map((r) => ({
          staffId: r.staff_id,
          start: new Date(r.starts_at),
          end: new Date(r.ends_at),
          kind: r.kind === "booking" ? "booking" : "time_off",
        }));

      for (const { dia, fechado } of dias.slice(i, fim)) {
        const slots = fechado ? [] : computeAvailability({
          date: dia,
          timezone,
          durationMinutes: servico.duration_minutes,
          bufferMinutes: negocio.buffer_minutes,
          minNoticeMinutes: negocio.min_notice_minutes,
          now,
          staffIds: elegiveis,
          workingHours,
          busy,
        });
        resultado.push({ dia, fechado, slots });
      }
      i = fim;
    }
    return resultado;
  });
}
