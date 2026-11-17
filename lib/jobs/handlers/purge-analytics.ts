import type postgres from "postgres";
import { enqueue } from "@/lib/jobs/enqueue";
import type { JobHandler } from "@/lib/jobs/worker";

/**
 * Retenção do analytics (E5): apaga eventos com mais de 400 dias e se reagenda para o dia seguinte.
 *
 * O worker não tem agendador de tarefas periódicas, então a repetição é um job que enfileira o
 * próximo. A chave de idempotência é o dia em que o job deve rodar: duas tentativas de agendar o
 * mesmo dia viram uma só. `agendarPurgeAnalytics` põe o primeiro job na fila quando o worker sobe.
 */
export const RETENCAO_ANALYTICS = "400 days";
export const TIPO_PURGE_ANALYTICS = "purge_analytics_events";
const INTERVALO_MS = 24 * 60 * 60 * 1000;

/** Dia UTC ("YYYY-MM-DD") em que o job deve rodar. */
export function chaveDoDia(instante: Date): string {
  return instante.toISOString().slice(0, 10);
}

export function chaveDeIdempotenciaDaPurge(instante: Date): string {
  return `${TIPO_PURGE_ANALYTICS}:${chaveDoDia(instante)}`;
}

/** Apaga os eventos vencidos e reagenda a próxima execução para 24 h depois. */
export function createPurgeAnalyticsHandler({ sql, agora = () => new Date() }: { sql: postgres.Sql; agora?: () => Date }): JobHandler {
  return async () => {
    const instante = agora();
    await sql`select public.purge_analytics_events(${RETENCAO_ANALYTICS}::interval)`;
    const proximo = new Date(instante.getTime() + INTERVALO_MS);
    await enqueue(sql, {
      type: TIPO_PURGE_ANALYTICS,
      payload: {},
      runAt: proximo,
      idempotencyKey: chaveDeIdempotenciaDaPurge(proximo),
    });
  };
}

/** Garante que existe um job de purge para hoje (o worker chama ao subir; repetir não duplica). */
export async function agendarPurgeAnalytics(sql: postgres.Sql, agora: Date = new Date()): Promise<boolean> {
  return enqueue(sql, {
    type: TIPO_PURGE_ANALYTICS,
    payload: {},
    runAt: agora,
    idempotencyKey: chaveDeIdempotenciaDaPurge(agora),
  });
}
