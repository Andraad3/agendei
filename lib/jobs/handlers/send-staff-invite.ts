import { buildStaffInviteEmail } from "@/lib/email/invite-messages";
import type { JobHandler } from "@/lib/jobs/worker";
import type { HandlerDeps } from "./send-confirmation";

/** Campos do payload do job `send_staff_invite` (ver lib/profissional/convites.ts). */
type PayloadConvite = { to: string; staffName: string; businessName: string; link: string };

function lerPayload(payload: Record<string, unknown>): PayloadConvite {
  const { to, staffName, businessName, link } = payload;
  if (
    typeof to !== "string" ||
    typeof staffName !== "string" ||
    typeof businessName !== "string" ||
    typeof link !== "string"
  ) {
    throw new Error("payload de convite incompleto");
  }
  return { to, staffName, businessName, link };
}

/**
 * Envia o convite do painel do profissional. O link leva o token em claro, então ele sai do job
 * (payload) assim que o e-mail foi entregue ao mailer: a tabela `jobs` não guarda o token depois.
 */
export function createSendStaffInviteHandler({ sql, mailer }: HandlerDeps): JobHandler {
  return async (job) => {
    const dados = lerPayload(job.payload);
    const message = await buildStaffInviteEmail(
      dados.to,
      { staffName: dados.staffName, businessName: dados.businessName, inviteUrl: dados.link },
      job.idempotency_key,
    );
    await mailer.send(message);
    await sql`update public.jobs set payload = payload - 'link' where id = ${job.id}::uuid`;
  };
}
