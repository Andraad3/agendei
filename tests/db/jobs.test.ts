/**
 * Fila de jobs e e-mails. Os handlers e a fila rodam como agendei_worker (conexão com
 * SET ROLE na sessão, igual ao worker de produção). Setup (reservas, relógio) usa o superusuário.
 *
 * GARANTIA DE ENTREGA: at-least-once + idempotência.
 *   - Um job só vira "concluído" (done_at) depois que o handler termina com sucesso.
 *   - Se o worker morre no meio, o lock expira e outro worker reprocessa: um job pode executar
 *     mais de uma vez, e o envio usa o idempotency_key como chave do provedor.
 *
 * Jobs de teste usam um `type` aleatório e o filtro `types` de claim_jobs, para não consumir
 * jobs de outros testes ou de outros worktrees rodando ao mesmo tempo.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EmailMessage, Mailer } from "@/lib/email/mailer";
import { backoffSeconds } from "@/lib/jobs/backoff";
import { criarArmazenamentoLocal } from "@/lib/storage/local";
import { join } from "node:path";
import { enqueue } from "@/lib/jobs/enqueue";
import { createHandlers } from "@/lib/jobs/handlers";
import { type JobHandlers, type JobRow, runOnce } from "@/lib/jobs/worker";
import {
  type Fixture,
  type Owner,
  type Sql,
  connectAdmin,
  connectAs,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
} from "./helpers";

const APP_URL = "http://app.test";
const armazenamentoDeTeste = criarArmazenamentoLocal(join(process.cwd(), ".data", "teste-jobs"));

/** Mailer de teste: registra cada chamada e simula o provedor (descarta chave repetida). */
class FakeMailer implements Mailer {
  calls: EmailMessage[] = [];
  delivered = new Map<string, EmailMessage>();

  async send(message: EmailMessage): Promise<void> {
    this.calls.push(message);
    const key = message.idempotencyKey ?? crypto.randomUUID();
    if (!this.delivered.has(key)) this.delivered.set(key, message);
  }
}

/** Tipo exclusivo de um teste, para o filtro de claim_jobs. */
const testType = () => `itest-${randomUUID()}`;

/** Início do atendimento: topo da hora daqui a `plus` (UTC == local, pois SP não tem horário de verão). */
async function topOfHourFromNow(sql: Sql, plus: string): Promise<string> {
  const [row] = await sql<{ t: Date }[]>`select date_trunc('hour', now() + ${plus}::interval) as t`;
  return row.t.toISOString();
}

/** Deixa o profissional disponível a qualquer hora (a regra de horário é testada em create-booking). */
async function openAllDay(sql: Sql, staffId: string) {
  await sql`update public.working_hours set start_time = '00:00', end_time = '24:00' where staff_id = ${staffId}::uuid`;
}

async function jobsFor(sql: Sql, bookingId: string) {
  return sql<{ type: string; run_at: Date; idempotency_key: string; payload: { booking_id: string } }[]>`
    select type, run_at, idempotency_key, payload from public.jobs
    where payload->>'booking_id' = ${bookingId}
    order by type`;
}

/** Relógio do banco (now()), para comparar run_at sem depender do relógio da máquina. */
async function dbNow(sql: Sql): Promise<Date> {
  const [row] = await sql<{ t: Date }[]>`select now() as t`;
  return row.t;
}

describe("fila de jobs e e-mails", () => {
  let admin: Sql;
  let worker: Sql;
  let owner: Owner;
  let f: Fixture;
  const bookingIds: string[] = [];
  const types: string[] = [];

  beforeAll(async () => {
    admin = connectAdmin(2);
    worker = connectAs("agendei_worker", 4);
    owner = await createOwner(admin, "jobs");
    f = await createFixture(admin, owner.id);
    await openAllDay(admin, f.staffId);
  });

  afterAll(async () => {
    await admin`
      delete from public.jobs
      where type = any(${types}::text[])
         or payload->>'booking_id' = any(${bookingIds}::text[])`;
    await deleteBusinesses(admin, [f.businessId]);
    await deleteOwner(admin, owner.id);
    await worker.end();
    await admin.end();
  });

  // Cada reserva ocupa um horário próprio (o profissional não pode ter sobreposição).
  // "far": 3 dias + k horas (gera lembrete). "near": 2 h + k horas, dentro de 24 h (não gera).
  let far = 0;
  let near = 0;
  async function book(kind: "far" | "near") {
    const plus = kind === "far" ? `${72 + far++} hours` : `${2 + near++} hours`;
    const start = await topOfHourFromNow(admin, plus);
    const [b] = await createBooking(admin, f, start, { email: `cliente-${randomUUID()}@example.test` });
    bookingIds.push(b.id);
    return { id: b.id as string, start: new Date(start) };
  }

  describe("trigger da reserva (outbox)", () => {
    it("reserva com 3 dias de antecedência gera confirmação e lembrete 24h antes", async () => {
      const { id, start } = await book("far");

      const jobs = await jobsFor(admin, id);
      expect(jobs.map((j) => j.type)).toEqual(["send_confirmation", "send_reminder"]);

      const confirmation = jobs.find((j) => j.type === "send_confirmation")!;
      expect(confirmation.idempotency_key).toBe(`send_confirmation:${id}`);
      expect(confirmation.payload).toEqual({ booking_id: id });
      expect(Math.abs(confirmation.run_at.getTime() - (await dbNow(admin)).getTime())).toBeLessThan(60_000);

      const reminder = jobs.find((j) => j.type === "send_reminder")!;
      expect(reminder.idempotency_key).toBe(`send_reminder:${id}`);
      expect(reminder.payload).toEqual({ booking_id: id });
      expect(reminder.run_at.getTime()).toBe(start.getTime() - 24 * 60 * 60 * 1000);
    });

    it("reserva com menos de 24h de antecedência gera só a confirmação", async () => {
      const { id } = await book("near");
      const jobs = await jobsFor(admin, id);
      expect(jobs.map((j) => j.type)).toEqual(["send_confirmation"]);
    });

    it("enfileirar de novo com a mesma chave não duplica o job", async () => {
      const { id } = await book("far");
      const type = testType();
      types.push(type);
      const key = `${type}:${id}`;

      const first = await enqueue(worker, { type, payload: { booking_id: id }, idempotencyKey: key });
      const second = await enqueue(worker, { type, payload: { booking_id: id }, idempotencyKey: key });
      const [{ count }] = await admin<{ count: number }[]>`
        select count(*)::int as count from public.jobs where idempotency_key = ${key}`;

      expect(first).toBe(true);
      expect(second).toBe(false);
      expect(count).toBe(1);

      // A confirmação da reserva continua única mesmo com enqueue repetido.
      const [{ count: confirmations }] = await admin<{ count: number }[]>`
        select count(*)::int as count from public.jobs where idempotency_key = ${`send_confirmation:${id}`}`;
      expect(confirmations).toBe(1);
    });
  });

  describe("claim_jobs", () => {
    it("dois workers em paralelo nunca pegam o mesmo job, e todos são processados uma vez", async () => {
      const type = testType();
      types.push(type);
      const N = 12;
      for (let i = 0; i < N; i++) {
        await enqueue(worker, { type, payload: { n: i }, idempotencyKey: `${type}:${i}` });
      }

      const w1 = connectAs("agendei_worker", 1);
      const w2 = connectAs("agendei_worker", 1);
      try {
        await Promise.all([w1`select 1`, w2`select 1`]);

        const claimedBy: Record<"w1" | "w2", string[]> = { w1: [], w2: [] };
        const drain = async (sql: Sql, name: "w1" | "w2") => {
          for (;;) {
            // Lote de 1 para maximizar a disputa pelo mesmo job.
            const rows = await sql<{ id: string }[]>`
              select id from public.claim_jobs(1, '5 minutes'::interval, ${[type]}::text[])`;
            if (rows.length === 0) return;
            claimedBy[name].push(rows[0].id);
            await sql`select public.complete_job(${rows[0].id}::uuid)`;
          }
        };
        await Promise.all([drain(w1, "w1"), drain(w2, "w2")]);

        const all = [...claimedBy.w1, ...claimedBy.w2];
        expect(all).toHaveLength(N);
        expect(new Set(all).size).toBe(N);

        const [{ done, attempts }] = await admin<{ done: number; attempts: number }[]>`
          select count(*) filter (where done_at is not null)::int as done,
                 coalesce(sum(attempts), 0)::int as attempts
          from public.jobs where type = ${type}`;
        expect(done).toBe(N);
        expect(attempts).toBe(N); // cada job foi reservado exatamente uma vez
      } finally {
        await w1.end();
        await w2.end();
      }
    });

    it("claim_jobs respeita run_at futuro e o filtro de tipos", async () => {
      const type = testType();
      types.push(type);
      await enqueue(worker, {
        type,
        payload: {},
        runAt: new Date(Date.now() + 60 * 60 * 1000),
        idempotencyKey: `${type}:future`,
      });

      const none = await worker`select * from public.claim_jobs(10, '5 minutes'::interval, ${[type]}::text[])`;
      expect(none).toHaveLength(0);

      const otherTypes = await worker`
        select * from public.claim_jobs(10, '5 minutes'::interval, ${["outro-tipo"]}::text[])`;
      expect(otherTypes).toHaveLength(0);
    });
  });

  describe("falhas, backoff e morte do job", () => {
    it("falha gera nova tentativa com run_at no futuro, pelo backoff, e depois de max_attempts o job morre", async () => {
      const type = testType();
      types.push(type);
      const key = `${type}:retry`;
      await enqueue(worker, { type, payload: {}, idempotencyKey: key });

      const handlers: JobHandlers = {
        [type]: async () => {
          throw new Error("smtp fora do ar");
        },
      };

      const [{ max_attempts }] = await admin<{ max_attempts: number }[]>`
        select max_attempts from public.jobs where idempotency_key = ${key}`;
      expect(max_attempts).toBe(5);

      for (let attempt = 1; attempt <= max_attempts; attempt++) {
        // Avança o relógio: a tentativa anterior já venceu o run_at.
        await admin`update public.jobs set run_at = now() where idempotency_key = ${key}`;
        const result = await runOnce(worker, handlers, { types: [type] });
        expect(result).toEqual({ claimed: 1, completed: 0, failed: 1 });

        const [job] = await admin<
          { attempts: number; run_at: Date; last_error: string; locked_at: Date | null; failed_at: Date | null; done_at: Date | null }[]
        >`select attempts, run_at, last_error, locked_at, failed_at, done_at from public.jobs where idempotency_key = ${key}`;
        expect(job.attempts).toBe(attempt);
        expect(job.last_error).toBe("smtp fora do ar");
        expect(job.locked_at).toBeNull();
        expect(job.done_at).toBeNull();

        if (attempt < max_attempts) {
          // Nova tentativa agendada no futuro, conforme o backoff (±3 s de tolerância).
          expect(job.failed_at).toBeNull();
          const delta = (job.run_at.getTime() - (await dbNow(admin)).getTime()) / 1000;
          expect(Math.abs(delta - backoffSeconds(attempt))).toBeLessThan(3);
        } else {
          // Esgotou: morto. Não roda mais, nem quando o tempo passar.
          expect(job.failed_at).not.toBeNull();
          await admin`update public.jobs set run_at = now() where idempotency_key = ${key}`;
          const after = await runOnce(worker, handlers, { types: [type] });
          expect(after.claimed).toBe(0);
        }
      }
    });

    it("job sem handler também falha", async () => {
      const type = testType();
      types.push(type);
      const key = `${type}:nohandler`;
      await enqueue(worker, { type, payload: {}, idempotencyKey: key });

      const result = await runOnce(worker, {}, { types: [type] });
      expect(result).toEqual({ claimed: 1, completed: 0, failed: 1 });

      const [job] = await admin<{ last_error: string; attempts: number }[]>`
        select last_error, attempts from public.jobs where idempotency_key = ${key}`;
      expect(job.last_error).toContain("nenhum handler");
      expect(job.attempts).toBe(1);
    });
  });

  describe("reinício do worker e lembrete", () => {
    it("worker morre sem completar: depois do lock timeout o job volta e o e-mail sai uma vez", async () => {
      const { id } = await book("far");
      const type = testType();
      types.push(type);
      await enqueue(worker, { type, payload: { booking_id: id }, idempotencyKey: `${type}:${id}` });

      const mailer = new FakeMailer();
      const handlers = createHandlers({ sql: worker, mailer, appUrl: APP_URL, storage: armazenamentoDeTeste });
      const jobHandlers: JobHandlers = { [type]: handlers.send_reminder };
      const dying = connectAs("agendei_worker", 1);
      try {
        // Worker A pega o job e morre antes de executar/completar.
        const [claimed] = await dying<JobRow[]>`
          select * from public.claim_jobs(1, '1 second'::interval, ${[type]}::text[])`;
        expect(claimed.attempts).toBe(1);

        // Worker B, logo depois: o lock ainda vale, nada a fazer.
        const early = await runOnce(worker, jobHandlers, { types: [type], lockTimeout: "1 second" });
        expect(early.claimed).toBe(0);
        expect(mailer.calls).toHaveLength(0);

        // Passou o lock timeout: o job volta e é processado.
        await new Promise((r) => setTimeout(r, 1_100));
        const late = await runOnce(worker, jobHandlers, { types: [type], lockTimeout: "1 second" });
        expect(late).toEqual({ claimed: 1, completed: 1, failed: 0 });

        expect(mailer.calls).toHaveLength(1);
        expect(mailer.calls[0].to).toMatch(/@example\.test$/);

        // Concluído: não roda de novo.
        const again = await runOnce(worker, jobHandlers, { types: [type], lockTimeout: "1 second" });
        expect(again.claimed).toBe(0);
        expect(mailer.calls).toHaveLength(1);

        const [job] = await admin<{ attempts: number; done_at: Date | null }[]>`
          select attempts, done_at from public.jobs where type = ${type}`;
        expect(job.attempts).toBe(2);
        expect(job.done_at).not.toBeNull();
      } finally {
        await dying.end();
      }
    });

    it("crash depois do envio e antes de completar: o reenvio usa a mesma chave e o provedor descarta", async () => {
      const { id } = await book("far");
      const type = testType();
      types.push(type);
      const key = `${type}:${id}`;
      await enqueue(worker, { type, payload: { booking_id: id }, idempotencyKey: key });

      const mailer = new FakeMailer();
      const handlers = createHandlers({ sql: worker, mailer, appUrl: APP_URL, storage: armazenamentoDeTeste });
      const dying = connectAs("agendei_worker", 1);
      try {
        // Worker A envia o e-mail e morre antes de chamar complete_job.
        const [claimed] = await dying<JobRow[]>`
          select * from public.claim_jobs(1, '1 second'::interval, ${[type]}::text[])`;
        await handlers.send_reminder(claimed);
        expect(mailer.calls).toHaveLength(1);

        await new Promise((r) => setTimeout(r, 1_100));
        const late = await runOnce(worker, { [type]: handlers.send_reminder }, { types: [type], lockTimeout: "1 second" });
        expect(late.completed).toBe(1);

        // O reenvio aconteceu (at-least-once), mas com a mesma chave: uma entrega só.
        expect(mailer.calls).toHaveLength(2);
        expect(mailer.calls.every((c) => c.idempotencyKey === key)).toBe(true);
        expect(mailer.delivered.size).toBe(1);
      } finally {
        await dying.end();
      }
    });
  });

  describe("handlers de e-mail (como agendei_worker)", () => {
    it("confirmação envia uma vez para o cliente com o link da página do negócio", async () => {
      const { id } = await book("far");
      const [booking] = await admin<{ customer_email: string }[]>`
        select customer_email from public.bookings where id = ${id}::uuid`;
      const mailer = new FakeMailer();
      const handlers = createHandlers({ sql: worker, mailer, appUrl: APP_URL, storage: armazenamentoDeTeste });
      const job = {
        id: randomUUID(),
        type: "send_confirmation",
        payload: { booking_id: id },
        idempotency_key: `send_confirmation:${id}`,
      } as unknown as JobRow;

      await handlers.send_confirmation(job);

      expect(mailer.calls).toHaveLength(1);
      const [msg] = mailer.calls;
      expect(msg.idempotencyKey).toBe(`send_confirmation:${id}`);
      expect(msg.subject).toContain("Reserva confirmada");
      expect(msg.to).toBe(booking.customer_email);
      expect(msg.html).toContain(`${APP_URL}/${f.slug}`);
      expect(msg.html).toContain("Zé"); // profissional da reserva
      expect(msg.text).toContain("Cliente Teste");
    });

    it("reserva cancelada: o handler termina sem enviar (sucesso)", async () => {
      const { id } = await book("far");
      await admin`update public.bookings set status = 'cancelled' where id = ${id}::uuid`;

      const mailer = new FakeMailer();
      const handlers = createHandlers({ sql: worker, mailer, appUrl: APP_URL, storage: armazenamentoDeTeste });
      const job = { id: randomUUID(), type: "send_reminder", payload: { booking_id: id }, idempotency_key: `send_reminder:${id}` } as unknown as JobRow;

      await expect(handlers.send_reminder(job)).resolves.toBeUndefined();
      await expect(handlers.send_confirmation(job)).resolves.toBeUndefined();
      expect(mailer.calls).toHaveLength(0);
    });
  });
});
