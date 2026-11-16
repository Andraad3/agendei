import type { JobHandlers } from "@/lib/jobs/worker";
import { type HandlerDeps, createSendConfirmationHandler } from "./send-confirmation";
import { createSendReminderHandler } from "./send-reminder";
import { createSendStaffInviteHandler } from "./send-staff-invite";
import { createDeleteObjectHandler } from "./delete-object";

export { createDeleteObjectHandler, createSendConfirmationHandler, createSendReminderHandler, createSendStaffInviteHandler };
export type { HandlerDeps };

/** Todos os handlers de job da aplicação, indexados pelo tipo. */
export function createHandlers(deps: HandlerDeps): JobHandlers {
  return {
    send_confirmation: createSendConfirmationHandler(deps),
    send_reminder: createSendReminderHandler(deps),
    send_staff_invite: createSendStaffInviteHandler(deps),
    delete_object: createDeleteObjectHandler({ storage: deps.storage }),
  };
}
