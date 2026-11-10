import { buildReminderEmail } from "@/lib/email/booking-messages";
import type { JobHandler } from "@/lib/jobs/worker";
import { toEmailData } from "./email-data";
import { type HandlerDeps } from "./send-confirmation";
import { loadBookingForEmail, readBookingId } from "./load-booking";

/**
 * Envia o lembrete 24h antes. Termina sem enviar (sucesso) se o lembrete não faz mais
 * sentido: reserva não confirmada (cancelada, concluída...) ou atendimento já passado.
 */
export function createSendReminderHandler({ sql, mailer, appUrl }: HandlerDeps): JobHandler {
  return async (job) => {
    const booking = await loadBookingForEmail(sql, readBookingId(job.payload));
    if (!booking || booking.status !== "confirmed") {
      return;
    }
    if (booking.starts_at.getTime() <= Date.now()) {
      return;
    }
    const message = await buildReminderEmail(
      booking.customer_email,
      toEmailData(booking, appUrl),
      job.idempotency_key,
    );
    await mailer.send(message);
  };
}
