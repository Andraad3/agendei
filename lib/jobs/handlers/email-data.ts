import { formatBookingWhen } from "@/lib/email/format";
import type { BookingEmailData } from "@/emails/layout";
import type { BookingForEmail } from "./load-booking";

/** Dados do e-mail a partir da reserva. `manageUrl` (T7) fica de fora por enquanto. */
export function toEmailData(booking: BookingForEmail, appUrl: string): BookingEmailData {
  return {
    customerName: booking.customer_name,
    businessName: booking.business_name,
    serviceName: booking.service_name,
    staffName: booking.staff_name,
    when: formatBookingWhen(booking.starts_at, booking.timezone),
    pageUrl: `${appUrl.replace(/\/$/, "")}/${booking.business_slug}`,
  };
}
