import "server-only";
import { cache } from "react";
import { proximosDias } from "@/components/booking/datas";
import type { BusyInterval, WorkingHoursInput } from "@/lib/availability";
import { withAnon } from "@/lib/db/client";
import { localDayBounds } from "@/lib/time";
import {
  ordenarPorRelevancia,
  proximoHorarioLivre,
  statusDoNegocio,
  type ProximoHorario,
  type StatusNegocio,
} from "@/lib/vitrine";
import type { ServicoPublico } from "./consultas";

const MINUTO_MS = 60_000;
const DIA_MS = 86_400_000;
/** Mesma janela do seletor de dias do fluxo. */
const DIAS_DE_BUSCA = 14;
/** `get_busy_intervals` aceita até 8 dias: 6 dias deixam folga para duração e intervalo. */
const DIAS_POR_CONSULTA = 6;
const LIMITE_DA_CONSULTA_MS = 8 * DIA_MS;

export type DestaqueDaVitrine = ProximoHorario & { servico: ServicoPublico; profissional: string };
export type Vitrine = { servicos: ServicoPublico[]; status: StatusNegocio | null; destaque: DestaqueDaVitrine | null };

type LinhaVinculo = { service_id: string; staff_id: string; staff_name: string };
type LinhaExpediente = { staff_id: string; weekday: number; start_time: string; end_time: string };
type LinhaOcupacao = { staff_id: string; starts_at: Date; ends_at: Date; kind: string };

/**
 * Dados do primeiro passo em uma transação: serviços por relevância, status e próximo horário. A
 * agenda é lida em blocos de 6 dias e para no primeiro bloco com vaga, então o caso comum faz uma
 * única consulta de ocupação. `cache` divide o resultado entre o status e os bilhetes do mesmo pedido.
 */
export const carregarVitrine = cache(async (businessId: string, fuso: string): Promise<Vitrine> =>
  withAnon(async (tx) => {
    const agora = new Date();
    const [negocio] = await tx<{ min_notice_minutes: number; buffer_minutes: number }[]>`
      select min_notice_minutes, buffer_minutes from public.businesses where id = ${businessId}::uuid`;
    const cadastrados = await tx<ServicoPublico[]>`
      select id, name, duration_minutes, price_cents
      from public.services
      where business_id = ${businessId}::uuid and active
      order by created_at, id`;
    const [{ ranking }] = await tx<{ ranking: string[] }[]>`
      select public.get_service_ranking(${businessId}::uuid) as ranking`;
    const servicos = ordenarPorRelevancia(cadastrados, ranking);
    if (!negocio || servicos.length === 0) return { servicos, status: null, destaque: null };

    const vinculos = await tx<LinhaVinculo[]>`
      select ss.service_id, s.id as staff_id, s.name as staff_name
      from public.staff_services ss
      join public.staff s on s.id = ss.staff_id
      where s.business_id = ${businessId}::uuid and s.active
        and ss.service_id = any(${servicos.map((s) => s.id)}::uuid[])
      order by s.name, s.id`;
    const idsDaEquipe = [...new Set(vinculos.map((v) => v.staff_id))];
    if (idsDaEquipe.length === 0) return { servicos, status: null, destaque: null };

    const expedientes = await tx<LinhaExpediente[]>`
      select staff_id, weekday, start_time, end_time
      from public.working_hours
      where staff_id = any(${idsDaEquipe}::uuid[])`;
    const workingHours: WorkingHoursInput[] = expedientes.map((e) => ({
      staffId: e.staff_id, weekday: e.weekday, start: e.start_time, end: e.end_time,
    }));
    const status = statusDoNegocio(agora, fuso, workingHours);

    const candidatos = servicos.map((s) => ({
      id: s.id,
      durationMinutes: s.duration_minutes,
      staffIds: vinculos.filter((v) => v.service_id === s.id).map((v) => v.staff_id),
    }));
    const bufferMs = negocio.buffer_minutes * MINUTO_MS;
    const maiorDuracaoMs = Math.max(...servicos.map((s) => s.duration_minutes)) * MINUTO_MS;
    const dias = proximosDias(agora, fuso, DIAS_DE_BUSCA);

    for (let i = 0; i < dias.length; i += DIAS_POR_CONSULTA) {
      const bloco = dias.slice(i, i + DIAS_POR_CONSULTA);
      const de = localDayBounds(bloco[0], fuso).startMs - bufferMs;
      const ate = localDayBounds(bloco[bloco.length - 1], fuso).endMs + maiorDuracaoMs + bufferMs;
      // Configuração fora do comum: sem ver a agenda inteira, melhor não oferecer horário.
      if (ate - de > LIMITE_DA_CONSULTA_MS) break;

      const ocupacao = await tx<LinhaOcupacao[]>`
        select staff_id, starts_at, ends_at, kind
        from public.get_busy_intervals(
          ${businessId}::uuid,
          ${new Date(de).toISOString()}::timestamptz,
          ${new Date(ate).toISOString()}::timestamptz)`;
      const busy: BusyInterval[] = ocupacao.map((o) => ({
        staffId: o.staff_id,
        start: new Date(o.starts_at),
        end: new Date(o.ends_at),
        kind: o.kind === "booking" ? "booking" : "time_off",
      }));

      const proximo = proximoHorarioLivre({
        dias: bloco,
        timezone: fuso,
        now: agora,
        bufferMinutes: negocio.buffer_minutes,
        minNoticeMinutes: negocio.min_notice_minutes,
        servicos: candidatos,
        workingHours,
        busy,
      });
      if (proximo) {
        const servico = servicos.find((s) => s.id === proximo.servicoId)!;
        const profissional = vinculos.find((v) => v.staff_id === proximo.staffId)?.staff_name ?? "";
        return { servicos, status, destaque: { ...proximo, servico, profissional } };
      }
    }
    return { servicos, status, destaque: null };
  }),
);
