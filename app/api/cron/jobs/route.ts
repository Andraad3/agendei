import { NextResponse, type NextRequest } from "next/server";
import postgres from "postgres";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { createMailer } from "@/lib/email/mailer";
import { createHandlers } from "@/lib/jobs/handlers";
import { runOnce } from "@/lib/jobs/worker";

/**
 * Worker da fila de jobs, disparado a cada minuto pelo pg_cron + pg_net no Supabase
 * (ver `supabase/migrations/20261111000400_cron_worker.sql`). Não usamos Vercel Cron.
 *
 * Uma passada por request: reserva até 20 jobs, executa e responde o resumo. O pg_cron
 * chama de novo no minuto seguinte, então a fila drena mesmo sem loop no servidor.
 *
 * Conexão: `DATABASE_URL`. Em produção é o pooler de transação do Supabase (porta 6543),
 * por isso `prepare: false` (o pooler não suporta prepared statements) e `max: 1`. A
 * conexão nasce e morre dentro da request.
 */

// Limite do plano Hobby da Vercel para funções. Uma passada de 20 e-mails cabe folgado.
export const maxDuration = 60;

const DEV_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const BATCH_SIZE = 20;

export async function POST(request: NextRequest) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }

  const databaseUrl = process.env.DATABASE_URL ?? devFallback();
  if (!databaseUrl) {
    return NextResponse.json({ error: "DATABASE_URL não configurada" }, { status: 500 });
  }

  const sql = postgres(databaseUrl, { max: 1, prepare: false, onnotice: () => {} });
  try {
    const handlers = createHandlers({
      sql,
      mailer: createMailer(),
      appUrl: process.env.APP_URL ?? "http://localhost:3000",
    });
    const result = await runOnce(sql, handlers, {
      batchSize: BATCH_SIZE,
      onError: (err, job) => {
        const where = job ? `job ${job.type} ${job.id}` : "passada";
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[cron/jobs] erro em ${where}: ${message}`);
      },
    });
    return NextResponse.json({
      claimed: result.claimed,
      completed: result.completed,
      failed: result.failed,
    });
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Fora de produção, sem DATABASE_URL, usa o Postgres do Supabase local (como o worker do script). */
function devFallback(): string | undefined {
  return process.env.NODE_ENV === "production" ? undefined : DEV_DATABASE_URL;
}

/** GET não faz nada aqui: o disparo é só POST com o segredo. */
export function GET() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
