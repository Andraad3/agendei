import type { JobHandlers } from "@/lib/jobs/worker";
import { type HandlerDeps, createSendConfirmationHandler } from "./send-confirmation";
import { createSendReminderHandler } from "./send-reminder";
import { createSendStaffInviteHandler } from "./send-staff-invite";
import { createDeleteObjectHandler } from "./delete-object";
import { createPurgeAnalyticsHandler, TIPO_PURGE_ANALYTICS } from "./purge-analytics";

export { createDeleteObjectHandler, createPurgeAnalyticsHandler, createSendConfirmationHandler, createSendReminderHandler, createSendStaffInviteHandler, TIPO_PURGE_ANALYTICS };
export type { HandlerDeps };

/** Todos os handlers de job da aplicação, indexados pelo tipo. */
export function createHandlers(deps: HandlerDeps): JobHandlers {
  return {
    send_confirmation: createSendConfirmationHandler(deps),
    send_reminder: createSendReminderHandler(deps),
    send_staff_invite: createSendStaffInviteHandler(deps),
    delete_object: createDeleteObjectHandler({ storage: deps.storage }),
    [TIPO_PURGE_ANALYTICS]: createPurgeAnalyticsHandler({ sql: deps.sql }),
  };
}
