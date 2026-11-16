import { buildConfirmationEmail } from "@/lib/email/booking-messages";
import type { Armazenamento } from "@/lib/storage/tipos";
import type { Mailer } from "@/lib/email/mailer";
import { obterSegredoDoToken } from "@/lib/booking-token";
import type { JobHandler } from "@/lib/jobs/worker";
import { toEmailData } from "./email-data";
import { type BookingForEmail, loadBookingForEmail, readBookingId } from "./load-booking";
import type postgres from "postgres";

export type HandlerDeps = {
  sql: postgres.Sql;
  mailer: Mailer;
  /** Armazenamento das fotos (job delete_object). Ver lib/storage/index.ts. */
  storage: Armazenamento;
  /** Origem pública da aplicação, ex.: http://localhost:3000. */
  appUrl: string;
  /** Segredo dos tokens de cancelar/remarcar. Padrão: BOOKING_TOKEN_SECRET (ver lib/booking-token.ts). */
  bookingTokenSecret?: string;
};

/**
 * Envia a confirmação (ou a "reserva remarcada", com `payload.rescheduled`). Se a reserva
 * não estiver mais confirmada, termina sem enviar (sucesso).
 */
export function createSendConfirmationHandler({ sql, mailer, appUrl, bookingTokenSecret }: HandlerDeps): JobHandler {
  const segredo = bookingTokenSecret ?? obterSegredoDoToken();
  return async (job) => {
    const booking: BookingForEmail | null = await loadBookingForEmail(sql, readBookingId(job.payload));
    if (!booking || booking.status !== "confirmed") {
      return;
    }
    const message = await buildConfirmationEmail(
      booking.customer_email,
      toEmailData(booking, appUrl, segredo),
      job.idempotency_key,
      { rescheduled: job.payload.rescheduled === true },
    );
    await mailer.send(message);
  };
}
