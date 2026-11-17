/**
 * Consultas da agenda usadas pelas rotas `/api/painel/agenda/*`. Rodam dentro de `withOwner`:
 * a RLS (bookings_owner_all, businesses_owner_all) já limita tudo ao que o dono enxerga, então
 * o `businessId` daqui é só o negócio do dono, nunca um valor vindo do cliente.
 */

import type { Tx } from "@/lib/db/client";
import {
  sqlRowToAgendaBooking,
  type AgendaBookingSqlRow,
  type AgendaBookingWithStatus,
  type InstantRange,
} from "@/lib/agenda-realtime";
import type { AgendaBooking } from "@/lib/agenda";

/** Negócio do dono (um por dono: `businesses_owner_id_key`), ou `null` se ainda não criou. */
export async function negocioDoDono(tx: Tx): Promise<string | null> {
  const rows = await tx<{ id: string }[]>`select id from public.businesses limit 1`;
  return rows[0]?.id ?? null;
}

/** Reservas que aparecem na agenda (confirmadas, concluídas e faltas) e sobrepõem `[from, to)`, por início. */
export async function reservasDaAgendaNoPeriodo(
  tx: Tx,
  businessId: string,
  range: InstantRange,
): Promise<AgendaBooking[]> {
  const rows = await tx<AgendaBookingSqlRow[]>`
    select b.id, b.period::text as period, b.customer_name, b.customer_phone, b.status::text as status,
           s.name as service_name, st.name as staff_name, b.staff_id::text as staff_id
    from public.bookings b
    join public.services s on s.id = b.service_id
    join public.staff st on st.id = b.staff_id
    where b.business_id = ${businessId}::uuid
      and b.status in ('confirmed', 'completed', 'no_show')
      and b.period && tstzrange(${range.from}::timestamptz, ${range.to}::timestamptz, '[)')
    order by lower(b.period), b.id`;
  return rows.flatMap((row) => {
    const booking = sqlRowToAgendaBooking(row);
    return booking ? [booking] : [];
  });
}

/** Uma reserva pelo id, em qualquer status (para saber se saiu da agenda). `null` se não existe ou não é do dono. */
export async function reservaPorId(
  tx: Tx,
  businessId: string,
  bookingId: string,
): Promise<AgendaBookingWithStatus | null> {
  const rows = await tx<AgendaBookingSqlRow[]>`
    select b.id, b.period::text as period, b.customer_name, b.customer_phone, b.status::text as status,
           s.name as service_name, st.name as staff_name, b.staff_id::text as staff_id
    from public.bookings b
    join public.services s on s.id = b.service_id
    join public.staff st on st.id = b.staff_id
    where b.id = ${bookingId}::uuid and b.business_id = ${businessId}::uuid`;
  const row = rows[0];
  if (!row) return null;
  const booking = sqlRowToAgendaBooking(row);
  return booking ? { ...booking, status: row.status } : null;
}
