/**
 * Agenda do profissional (E1). Consultas em `withStaff`, sem filtro por profissional na
 * aplicação: a policy bookings_staff_read devolve só as reservas do próprio profissional.
 * Nunca selecionamos customer_email (o papel nem tem o grant).
 */
import { z } from "zod";
import { withStaff, type Sql } from "@/lib/db/client";
import { sqlRowToAgendaBooking, type AgendaBookingSqlRow, type InstantRange } from "@/lib/agenda-realtime";
import type { AgendaBooking } from "@/lib/agenda";

const DIA_MS = 24 * 60 * 60 * 1000;
/** A agenda mostra um dia ou uma semana: a janela de uma consulta é limitada. */
const MAX_JANELA_MS = 62 * DIA_MS;

/** Faixa `from`/`to` (ISO 8601 com fuso) da agenda: to depois de from, no máximo 62 dias. */
export const intervaloDaAgendaSchema = z
  .object({ from: z.iso.datetime({ offset: true }), to: z.iso.datetime({ offset: true }) })
  .refine((r) => Date.parse(r.to) > Date.parse(r.from), { message: "to deve ser depois de from" })
  .refine((r) => Date.parse(r.to) - Date.parse(r.from) <= MAX_JANELA_MS, { message: "janela grande demais" });

/** Reservas da faixa `[de, ate)` que são do profissional (RLS) e aparecem na agenda (confirmadas, concluídas, faltas). */
export async function reservasDoProfissionalNoPeriodo(
  userId: string,
  range: InstantRange,
  sql?: Sql,
): Promise<AgendaBooking[]> {
  const linhas = await withStaff(
    userId,
    (tx) => tx<AgendaBookingSqlRow[]>`
      select b.id, b.period::text as period, b.customer_name, b.customer_phone, b.status::text as status,
             sv.name as service_name, st.name as staff_name, b.staff_id::text as staff_id
      from public.bookings b
      join public.services sv on sv.id = b.service_id
      join public.staff st on st.id = b.staff_id
      where b.status in ('confirmed', 'completed', 'no_show')
        and b.period && tstzrange(${range.from}::timestamptz, ${range.to}::timestamptz, '[)')
      order by lower(b.period), b.id`,
    sql,
  );
  return linhas.flatMap((linha) => {
    const reserva = sqlRowToAgendaBooking(linha);
    return reserva ? [reserva] : [];
  });
}

/**
 * Uma reserva do profissional pelo id, em qualquer status (para saber se saiu da agenda).
 * `null` se não existe ou não é dele: a RLS não devolve a linha, e o chamador não distingue os dois.
 */
export async function reservaDoProfissionalPorId(
  userId: string,
  bookingId: string,
  sql?: Sql,
): Promise<AgendaBooking | null> {
  const linhas = await withStaff(
    userId,
    (tx) => tx<AgendaBookingSqlRow[]>`
      select b.id, b.period::text as period, b.customer_name, b.customer_phone, b.status::text as status,
             sv.name as service_name, st.name as staff_name, b.staff_id::text as staff_id
      from public.bookings b
      join public.services sv on sv.id = b.service_id
      join public.staff st on st.id = b.staff_id
      where b.id = ${bookingId}::uuid`,
    sql,
  );
  const linha = linhas[0];
  if (!linha) return null;
  return sqlRowToAgendaBooking(linha);
}
