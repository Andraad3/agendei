import { signBookingToken } from "@/lib/booking-token";
import { formatBookingWhen } from "@/lib/email/format";
import type { BookingEmailData } from "@/emails/layout";
import type { BookingForEmail } from "./load-booking";

/**
 * Dados do e-mail a partir da reserva. O `manageUrl` leva a um token assinado cuja
 * validade termina no início do atendimento (T7).
 */
export function toEmailData(booking: BookingForEmail, appUrl: string, tokenSecret: string): BookingEmailData {
  const base = appUrl.replace(/\/$/, "");
  const token = signBookingToken({ bookingId: booking.id, expiresAt: booking.starts_at }, tokenSecret);
  return {
    customerName: booking.customer_name,
    businessName: booking.business_name,
    serviceName: booking.service_name,
    staffName: booking.staff_name,
    when: formatBookingWhen(booking.starts_at, booking.timezone),
    pageUrl: `${base}/${booking.business_slug}`,
    manageUrl: `${base}/reserva/${token}`,
  };
}
