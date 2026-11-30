import "server-only";
import { withWorker } from "@/lib/db/client";

/**
 * Operações sobre uma reserva pelo token (papel agendei_worker). O chamador já verificou o
 * HMAC do token (lib/booking-token.ts) antes de chegar aqui. As funções são security definer.
 */

export type LinhaGerenciavel = {
  booking_id: string;
  business_id: string;
  status: string;
  starts_at: Date;
  ends_at: Date;
  customer_first_name: string;
  business_name: string;
  business_slug: string;
  business_timezone: string;
  cancel_notice_minutes: number;
  service_id: string;
  service_name: string;
  service_duration_minutes: number;
  staff_id: string;
  staff_name: string;
  price_cents: number | null;
  accent_color: string;
  photo_key: string | null;
  banner_key: string | null;
  banner_tint: string | null;
  staff_photo_key: string | null;
};

export function buscarParaGerenciar(bookingId: string): Promise<LinhaGerenciavel[]> {
  return withWorker((tx) => tx<LinhaGerenciavel[]>`
    select info.*, b.price_cents, n.accent_color, n.photo_key, n.banner_key, n.banner_tint,
      p.photo_key as staff_photo_key
    from public.get_booking_for_manage(${bookingId}::uuid) info
    join public.bookings b on b.id = info.booking_id
    join public.businesses n on n.id = info.business_id
    join public.staff p on p.id = info.staff_id`);
}

export async function cancelarPorId(bookingId: string): Promise<void> {
  await withWorker((tx) => tx`select id from public.cancel_booking(${bookingId}::uuid)`);
}

export async function remarcarPorId(bookingId: string, novoInicio: string, novoStaffId: string): Promise<void> {
  await withWorker((tx) => tx`
    select id from public.reschedule_booking(
      ${bookingId}::uuid, ${novoInicio}::timestamptz, ${novoStaffId}::uuid)`);
}
