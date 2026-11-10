import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Autorização da rota que o pg_cron chama a cada minuto (ver
 * `supabase/migrations/20261111000400_cron_worker.sql`).
 *
 * Regra: `Authorization: Bearer <CRON_SECRET>`. Sem `CRON_SECRET` definido (ou vazio),
 * ninguém passa. A comparação é em tempo constante: os dois lados viram SHA-256 (mesmo
 * tamanho, sem vazar o comprimento do segredo) e são comparados com `timingSafeEqual`.
 */
export function isAuthorizedCronRequest(
  authorizationHeader: string | null | undefined,
  cronSecret: string | null | undefined,
): boolean {
  if (!cronSecret) return false;
  if (!authorizationHeader) return false;

  const match = /^Bearer (.+)$/.exec(authorizationHeader);
  if (!match) return false;

  const presented = createHash("sha256").update(match[1], "utf8").digest();
  const expected = createHash("sha256").update(cronSecret, "utf8").digest();
  return timingSafeEqual(presented, expected);
}
