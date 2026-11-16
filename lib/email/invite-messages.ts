import { render } from "@react-email/render";
import { StaffInviteEmail, type StaffInviteEmailData } from "@/emails/staff-invite";
import type { EmailMessage } from "./mailer";

/** Monta o e-mail do convite de profissional (HTML e texto). */
export async function buildStaffInviteEmail(
  to: string,
  data: StaffInviteEmailData,
  idempotencyKey?: string,
): Promise<EmailMessage> {
  const element = StaffInviteEmail(data);
  return {
    to,
    subject: `Convite: agenda de ${data.businessName}`,
    html: await render(element),
    text: await render(element, { plainText: true }),
    idempotencyKey,
  };
}
