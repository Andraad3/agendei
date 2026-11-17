import { z } from "zod";

/** Tipos de evento aceitos pelo endpoint (espelha o check de analytics_events.kind). */
export const TIPOS_DE_EVENTO = [
  "page_view",
  "service_click",
  "step_view",
  "whatsapp_click",
  "instagram_click",
  "map_click",
  "share_click",
] as const;

/** Passos do fluxo de reserva que o rastreador reporta (espelha o check de analytics_events.step). */
export const PASSOS_DE_EVENTO = ["profissional", "dia", "horario", "dados", "confirmado"] as const;

/** Corpo do POST /api/eventos: acima disso nem é lido. */
export const LIMITE_CORPO_BYTES = 1024;

/**
 * Corpo do POST /api/eventos. Regras cruzadas: `step` só com `step_view` (e step_view exige step),
 * e `service_click` exige `serviceId`. O endpoint responde 204 em qualquer erro; estas regras só
 * decidem se há gravação.
 */
export const eventoSchema = z
  .object({
    slug: z.string().min(1).max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    kind: z.enum(TIPOS_DE_EVENTO),
    serviceId: z.uuid().optional(),
    step: z.enum(PASSOS_DE_EVENTO).optional(),
  })
  .refine((e) => (e.kind === "step_view") === (e.step !== undefined), {
    message: "step só acompanha step_view",
    path: ["step"],
  })
  .refine((e) => e.kind !== "service_click" || e.serviceId !== undefined, {
    message: "service_click exige serviceId",
    path: ["serviceId"],
  });

export type EventoRecebido = z.infer<typeof eventoSchema>;
