import type postgres from "postgres";

type Sql = postgres.Sql;

export type EnqueueInput = {
  type: string;
  payload: Record<string, unknown>;
  /** Quando rodar. Padrão: agora. */
  runAt?: Date;
  /** Chave de idempotência: enfileirar de novo com a mesma chave não cria outro job. */
  idempotencyKey: string;
};

/**
 * Enfileira um job fora do trigger de reservas. Devolve `true` se criou o job e
 * `false` se a chave já existia (nada foi duplicado).
 */
export async function enqueue(sql: Sql, input: EnqueueInput): Promise<boolean> {
  const rows = await sql<{ id: string }[]>`
    insert into public.jobs (type, payload, run_at, idempotency_key)
    values (
      ${input.type},
      ${sql.json(input.payload as postgres.JSONValue)},
      ${input.runAt ?? new Date()},
      ${input.idempotencyKey}
    )
    on conflict (idempotency_key) do nothing
    returning id`;
  return rows.length > 0;
}
