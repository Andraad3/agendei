import { buildConfirmationEmail } from "@/lib/email/booking-messages";
import type { Mailer } from "@/lib/email/mailer";
import type { JobHandler } from "@/lib/jobs/worker";
import { toEmailData } from "./email-data";
import { type BookingForEmail, loadBookingForEmail, readBookingId } from "./load-booking";
import type postgres from "postgres";

export type HandlerDeps = {
  sql: postgres.Sql;
  mailer: Mailer;
  /** Origem pública da aplicação, ex.: http://localhost:3000. */
  appUrl: string;
};

/** Envia a confirmação. Se a reserva não estiver mais confirmada, termina sem enviar (sucesso). */
export function createSendConfirmationHandler({ sql, mailer, appUrl }: HandlerDeps): JobHandler {
  return async (job) => {
    const booking: BookingForEmail | null = await loadBookingForEmail(sql, readBookingId(job.payload));
    if (!booking || booking.status !== "confirmed") {
      return;
    }
    const message = await buildConfirmationEmail(
      booking.customer_email,
      toEmailData(booking, appUrl),
      job.idempotency_key,
    );
    await mailer.send(message);
  };
}
