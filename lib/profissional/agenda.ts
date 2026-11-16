/**
 * Agenda do profissional (E1). Consultas em `withStaff`, sem filtro por profissional na
 * aplicação: a policy bookings_staff_read devolve só as reservas do próprio profissional.
 * Nunca selecionamos customer_email (o papel nem tem o grant).
 */
import { withStaff, type Sql } from "@/lib/db/client";
import { sqlRowToAgendaBooking, type AgendaBookingSqlRow, type InstantRange } from "@/lib/agenda-realtime";
import type { AgendaBooking } from "@/lib/agenda";

/** Reservas confirmadas da faixa `[de, ate)` que são do profissional (RLS). */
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
      where b.status = 'confirmed'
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
