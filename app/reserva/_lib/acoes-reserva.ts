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
};

export function buscarParaGerenciar(bookingId: string): Promise<LinhaGerenciavel[]> {
  return withWorker((tx) => tx<LinhaGerenciavel[]>`
    select * from public.get_booking_for_manage(${bookingId}::uuid)`);
}

export async function buscarCorDoNegocio(businessId: string): Promise<string> {
  const [row] = await withWorker((tx) => tx<{ accent_color: string }[]>`
    select accent_color from public.businesses where id = ${businessId}::uuid limit 1`);
  return row?.accent_color ?? "blue";
}

export async function cancelarPorId(bookingId: string): Promise<void> {
  await withWorker((tx) => tx`select id from public.cancel_booking(${bookingId}::uuid)`);
}

export async function remarcarPorId(bookingId: string, novoInicio: string, novoStaffId: string): Promise<void> {
  await withWorker((tx) => tx`
    select id from public.reschedule_booking(
      ${bookingId}::uuid, ${novoInicio}::timestamptz, ${novoStaffId}::uuid)`);
}
