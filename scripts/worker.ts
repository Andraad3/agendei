/**
 * Worker da fila de jobs (T5).
 *
 *   pnpm worker        loop contínuo (Ctrl+C ou SIGTERM para parar com limpeza)
 *   pnpm worker:once   uma passada e sai
 *
 * Conexão: DATABASE_URL (padrão: Postgres do Supabase local). Conecta como superusuário
 * local; em produção use a connection string do Supabase com acesso ao schema public.
 */
import postgres from "postgres";
import { createMailer } from "../lib/email/mailer";
import { createHandlers } from "../lib/jobs/handlers";
import { runOnce, runWorker } from "../lib/jobs/worker";

const DEFAULT_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

async function main() {
  const once = process.argv.includes("--once");
  const databaseUrl = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";

  const sql = postgres(databaseUrl, { max: 4, onnotice: () => {} });
  const handlers = createHandlers({ sql, mailer: createMailer(), appUrl });
  const onError = (err: unknown, job: { id: string; type: string } | null) => {
    const where = job ? `job ${job.type} ${job.id}` : "passada";
    console.error(`[worker] erro em ${where}:`, err instanceof Error ? err.message : err);
  };

  try {
    if (once) {
      const result = await runOnce(sql, handlers, { onError });
      console.log(
        `[worker] passada: reservados=${result.claimed} concluídos=${result.completed} falhas=${result.failed}`,
      );
      return;
    }

    const controller = new AbortController();
    const stop = (signal: NodeJS.Signals) => {
      console.log(`[worker] ${signal} recebido, parando após o job em curso...`);
      controller.abort();
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);

    console.log("[worker] rodando (polling)...");
    await runWorker(sql, handlers, { signal: controller.signal, onError });
    console.log("[worker] parado.");
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error("[worker] falha fatal:", err);
  process.exit(1);
});
