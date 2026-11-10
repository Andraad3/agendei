import { buildReminderEmail } from "@/lib/email/booking-messages";
import { obterSegredoDoToken } from "@/lib/booking-token";
import type { JobHandler } from "@/lib/jobs/worker";
import { toEmailData } from "./email-data";
import { type HandlerDeps } from "./send-confirmation";
import { loadBookingForEmail, readBookingId } from "./load-booking";

/**
 * Envia o lembrete 24h antes. Termina sem enviar (sucesso) se o lembrete não faz mais
 * sentido: reserva não confirmada (cancelada, concluída...), atendimento já passado, ou
 * horário que não é mais o da reserva (remarcada depois de o lembrete ser criado).
 */
export function createSendReminderHandler({ sql, mailer, appUrl, bookingTokenSecret }: HandlerDeps): JobHandler {
  const segredo = bookingTokenSecret ?? obterSegredoDoToken();
  return async (job) => {
    const booking = await loadBookingForEmail(sql, readBookingId(job.payload));
    if (!booking || booking.status !== "confirmed") {
      return;
    }
    if (booking.starts_at.getTime() <= Date.now()) {
      return;
    }
    const esperado = job.payload.starts_at;
    if (typeof esperado === "string" && Date.parse(esperado) !== booking.starts_at.getTime()) {
      return;
    }
    const message = await buildReminderEmail(
      booking.customer_email,
      toEmailData(booking, appUrl, segredo),
      job.idempotency_key,
    );
    await mailer.send(message);
  };
}
