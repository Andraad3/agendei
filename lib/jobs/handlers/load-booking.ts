import type postgres from "postgres";

type Sql = postgres.Sql;

/** Reserva com negócio, serviço e profissional, pronta para o e-mail. */
export type BookingForEmail = {
  id: string;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  customer_name: string;
  customer_email: string;
  /** Início do atendimento, em UTC. */
  starts_at: Date;
  service_name: string;
  staff_name: string;
  business_name: string;
  business_slug: string;
  timezone: string;
};

export async function loadBookingForEmail(sql: Sql, bookingId: string): Promise<BookingForEmail | null> {
  const rows = await sql<BookingForEmail[]>`
    select
      b.id,
      b.status,
      b.customer_name,
      b.customer_email,
      lower(b.period) as starts_at,
      s.name as service_name,
      st.name as staff_name,
      biz.name as business_name,
      biz.slug as business_slug,
      biz.timezone
    from public.bookings b
    join public.businesses biz on biz.id = b.business_id
    join public.services s on s.id = b.service_id
    join public.staff st on st.id = b.staff_id
    where b.id = ${bookingId}::uuid`;
  return rows[0] ?? null;
}

/** Lê o booking_id do payload. Payload malformado é erro permanente (vai para retry e depois morre). */
export function readBookingId(payload: Record<string, unknown>): string {
  const id = payload.booking_id;
  if (typeof id !== "string" || id.length === 0) {
    throw new Error("payload sem booking_id");
  }
  return id;
}
