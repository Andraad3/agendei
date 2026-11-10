import { render } from "@react-email/render";
import { BookingConfirmationEmail } from "@/emails/booking-confirmation";
import { BookingReminderEmail } from "@/emails/booking-reminder";
import type { BookingEmailData } from "@/emails/layout";
import type { EmailMessage } from "./mailer";

/**
 * Monta o e-mail de confirmação (HTML e texto) para o destinatário. Com `rescheduled`,
 * usa o mesmo template com assunto de "reserva remarcada" (T7).
 */
export async function buildConfirmationEmail(
  to: string,
  data: BookingEmailData,
  idempotencyKey?: string,
  options: { rescheduled?: boolean } = {},
): Promise<EmailMessage> {
  const element = BookingConfirmationEmail(data);
  const assunto = options.rescheduled
    ? `Reserva remarcada: ${data.serviceName} em ${data.businessName}`
    : `Reserva confirmada: ${data.serviceName} em ${data.businessName}`;
  return {
    to,
    subject: assunto,
    html: await render(element),
    text: await render(element, { plainText: true }),
    idempotencyKey,
  };
}

/** Monta o lembrete 24h antes (HTML e texto). */
export async function buildReminderEmail(
  to: string,
  data: BookingEmailData,
  idempotencyKey?: string,
): Promise<EmailMessage> {
  const element = BookingReminderEmail(data);
  return {
    to,
    subject: `Lembrete: ${data.serviceName} em ${data.businessName}`,
    html: await render(element),
    text: await render(element, { plainText: true }),
    idempotencyKey,
  };
}
