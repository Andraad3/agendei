/**
 * Backoff exponencial dos jobs. Função pura, espelho da fórmula em
 * `public.fail_job` (supabase/migrations/20261111000100_jobs_queue.sql):
 *
 *   run_at = now() + min(2^attempts * 30 s, 1 h)
 *
 * `attempts` é o número de tentativas já feitas (o claim_jobs já incrementou).
 */
export const BACKOFF_BASE_SECONDS = 30;
export const BACKOFF_CAP_SECONDS = 60 * 60;

export function backoffSeconds(attempts: number): number {
  if (!Number.isInteger(attempts) || attempts < 0) {
    throw new RangeError(`attempts inválido: ${attempts}`);
  }
  return Math.min(2 ** attempts * BACKOFF_BASE_SECONDS, BACKOFF_CAP_SECONDS);
}
