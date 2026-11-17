/**
 * Worker da fila de jobs (T5).
 *
 *   pnpm worker        loop contínuo (Ctrl+C ou SIGTERM para parar com limpeza)
 *   pnpm worker:once   uma passada e sai
 *
 * Conexão: DATABASE_URL (mesmo valor do app, usuário agendei_app). Cada conexão do pool abre
 * com `SET ROLE agendei_worker` (createSql com papel), então o worker nunca roda como
 * superusuário: só tem os privilégios da fila e dos e-mails (db/migrations/0002_rls_grants.sql).
 */
import { createMailer } from "../lib/email/mailer";
import { createSql, DEFAULT_DATABASE_URL } from "../lib/db/client";
import { obterArmazenamento } from "../lib/storage";
import { createHandlers } from "../lib/jobs/handlers";
import { runOnce, runWorker } from "../lib/jobs/worker";
import { agendarPurgeAnalytics } from "../lib/jobs/handlers/purge-analytics";

async function main() {
  const once = process.argv.includes("--once");
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";

  const sql = createSql({ url: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL, max: 4, papel: "agendei_worker" });
  const handlers = createHandlers({ sql, mailer: createMailer(), appUrl, storage: obterArmazenamento() });
  const onError = (err: unknown, job: { id: string; type: string } | null) => {
    const where = job ? `job ${job.type} ${job.id}` : "passada";
    console.error(`[worker] erro em ${where}:`, err instanceof Error ? err.message : err);
  };

  try {
    // Retenção do analytics: garante o job do dia (idempotente; o próprio job se reagenda).
    await agendarPurgeAnalytics(sql);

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
