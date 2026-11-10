import { z } from "zod";
import { isLocalDate, zonedTimeToUtc } from "@/lib/agenda";

/** Valor de `<input type="datetime-local">`: "YYYY-MM-DDTHH:MM", hora local do negócio. */
const LOCAL_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

const localDateTime = z
  .string()
  .regex(LOCAL_DATETIME_REGEX, "Informe data e hora")
  .refine((value) => isLocalDate(value.slice(0, 10)), { message: "Data inválida" });

const MAX_BLOCK_MS = 366 * 24 * 60 * 60 * 1000;

/**
 * Bloqueio (`time_off`). A entrada é hora local do negócio; a saída são instantes UTC
 * prontos para o banco. O fim precisa ser depois do início e o bloqueio não pode
 * passar de um ano.
 */
export function makeTimeOffSchema(timezone: string) {
  return z
    .object({
      startsAt: localDateTime,
      endsAt: localDateTime,
    })
    .transform((value, ctx) => {
      const start = zonedTimeToUtc(value.startsAt.slice(0, 10), value.startsAt.slice(11), timezone);
      const end = zonedTimeToUtc(value.endsAt.slice(0, 10), value.endsAt.slice(11), timezone);
      if (end.getTime() <= start.getTime()) {
        ctx.addIssue({
          code: "custom",
          path: ["endsAt"],
          message: "O fim precisa ser depois do início",
        });
        return z.NEVER;
      }
      if (end.getTime() - start.getTime() > MAX_BLOCK_MS) {
        ctx.addIssue({
          code: "custom",
          path: ["endsAt"],
          message: "Bloqueio longo demais (máximo de 1 ano)",
        });
        return z.NEVER;
      }
      return { start, end };
    });
}
