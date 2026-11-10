import type postgres from "postgres";

type Sql = postgres.Sql;

/** Linha da fila como o worker a recebe de claim_jobs. */
export type JobRow = {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  idempotency_key: string;
  attempts: number;
  max_attempts: number;
  run_at: Date;
};

/** Handler de um tipo de job. Lança erro para falhar (vira retry com backoff). */
export type JobHandler = (job: JobRow) => Promise<void>;
export type JobHandlers = Record<string, JobHandler>;

export type RunOnceOptions = {
  /** Quantos jobs reservar por passada. Padrão: 10. */
  batchSize?: number;
  /** Após esse tempo sem completar, o lock expira e o job volta para a fila. Padrão: 5 min. */
  lockTimeout?: string;
  /** Só reserva jobs destes tipos (padrão: todos). */
  types?: string[];
  onError?: (err: unknown, job: JobRow | null) => void;
};

export type RunOnceResult = { claimed: number; completed: number; failed: number };

/**
 * Uma passada: reserva até `batchSize` jobs prontos, executa cada um e marca como
 * concluído (complete_job) ou falho (fail_job, com backoff). Job sem handler também falha.
 */
export async function runOnce(
  sql: Sql,
  handlers: JobHandlers,
  options: RunOnceOptions = {},
): Promise<RunOnceResult> {
  const batchSize = options.batchSize ?? 10;
  const lockTimeout = options.lockTimeout ?? "5 minutes";
  const types = options.types ?? null;

  const jobs = await sql<JobRow[]>`
    select * from public.claim_jobs(
      ${batchSize}::int,
      ${lockTimeout}::interval,
      ${types}::text[]
    )`;

  const result: RunOnceResult = { claimed: jobs.length, completed: 0, failed: 0 };

  for (const job of jobs) {
    const handler = handlers[job.type];
    try {
      if (!handler) {
        throw new Error(`nenhum handler para o tipo "${job.type}"`);
      }
      await handler(job);
      await sql`select public.complete_job(${job.id}::uuid)`;
      result.completed += 1;
    } catch (err) {
      result.failed += 1;
      options.onError?.(err, job);
      await sql`select public.fail_job(${job.id}::uuid, ${errorMessage(err)}::text)`;
    }
  }

  return result;
}

export type RunWorkerOptions = RunOnceOptions & {
  /** Intervalo entre passadas quando a fila está vazia. Padrão: 5 s. */
  pollIntervalMs?: number;
  /** Abortar para parar o loop com limpeza (o job em curso termina antes). */
  signal?: AbortSignal;
};

/**
 * Loop do worker. Roda passadas enquanto `signal` não for abortado. Quando a fila
 * está vazia (ou a passada falha, por exemplo banco fora do ar), espera
 * `pollIntervalMs` antes de tentar de novo. Erros de passada não derrubam o loop.
 */
export async function runWorker(
  sql: Sql,
  handlers: JobHandlers,
  options: RunWorkerOptions = {},
): Promise<void> {
  const pollIntervalMs = options.pollIntervalMs ?? 5_000;
  const signal = options.signal;

  while (!signal?.aborted) {
    let idle = false;
    try {
      const { claimed } = await runOnce(sql, handlers, options);
      idle = claimed === 0;
    } catch (err) {
      options.onError?.(err, null);
      idle = true;
    }
    if (idle) {
      await sleep(pollIntervalMs, signal);
    }
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
