import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Sql, captureError, connect } from "./helpers";

// Cron do worker (T9): migration 20261111000400_cron_worker.sql.
// Os segredos de teste vão para o Vault de verdade (commit), e são apagados no fim.
// A chamada de trigger_jobs_worker() que enfileiraria um HTTP roda numa transação que é
// desfeita: a request nunca é enviada, então o teste não depende de nada rodando em :3000.

const JOB_NAME = "agendei-jobs-worker";
const SEGREDOS = ["agendei_app_url", "agendei_cron_secret"];
const APP_URL = "https://app-de-teste.example";
const CRON_SECRET = "segredo-de-teste-do-cron-123";
const URL_ESPERADA = "https://app-de-teste.example/api/cron/jobs";

class Desfazer extends Error {}

/** Roda `fn` numa transação e a desfaz sempre; devolve o que `fn` retornou. */
async function desfazendo<T>(sql: Sql, fn: (tx: Sql) => Promise<T>): Promise<T> {
  let resultado!: T;
  try {
    await sql.begin(async (tx) => {
      resultado = await fn(tx as unknown as Sql);
      throw new Desfazer();
    });
  } catch (err) {
    if (!(err instanceof Desfazer)) throw err;
  }
  return resultado;
}

describe("cron do worker de jobs", () => {
  let sql: Sql;

  beforeAll(async () => {
    sql = connect(2);
    await sql`delete from vault.secrets where name = any(${SEGREDOS}::text[])`;
  });

  afterAll(async () => {
    await sql`delete from vault.secrets where name = any(${SEGREDOS}::text[])`;
    await sql.end({ timeout: 5 });
  });

  it("o job do cron existe, com o schedule de todo minuto e o comando certo", async () => {
    const [job] = await sql<{ schedule: string; command: string; active: boolean }[]>`
      select schedule, command, active from cron.job where jobname = ${JOB_NAME}`;
    expect(job).toBeDefined();
    expect(job.schedule).toBe("* * * * *");
    expect(job.command).toBe("select public.trigger_jobs_worker()");
    expect(job.active).toBe(true);
  });

  it("sem segredos no Vault, trigger_jobs_worker() não enfileira nenhuma request", async () => {
    const contar = async (tx: Sql) => {
      const [linha] = await tx<{ n: number }[]>`select count(*)::int as n from net.http_request_queue`;
      return linha.n;
    };
    const antes = await contar(sql);
    const depois = await desfazendo(sql, async (tx) => {
      await tx`select public.trigger_jobs_worker()`;
      return contar(tx);
    });
    expect(depois).toBe(antes);
  });

  it("com os segredos no Vault, enfileira um POST com a URL e o header certos", async () => {
    await sql`select vault.create_secret(${APP_URL + "/"}::text, 'agendei_app_url')`;
    await sql`select vault.create_secret(${CRON_SECRET}::text, 'agendei_cron_secret')`;

    const linhas = await desfazendo(sql, async (tx) => {
      await tx`select public.trigger_jobs_worker()`;
      return tx<
        {
          method: string;
          url: string;
          authorization: string | null;
          content_type: string | null;
          body: string | null;
          timeout_milliseconds: number;
        }[]
      >`
        select method::text as method,
               url,
               headers->>'Authorization' as authorization,
               headers->>'Content-Type' as content_type,
               convert_from(body, 'UTF8') as body,
               timeout_milliseconds
          from net.http_request_queue
         where url = ${URL_ESPERADA}`;
    });

    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      method: "POST",
      url: URL_ESPERADA,
      authorization: `Bearer ${CRON_SECRET}`,
      content_type: "application/json",
      body: "{}",
      timeout_milliseconds: 10000,
    });
  });

  it("anon e authenticated não têm EXECUTE em trigger_jobs_worker()", async () => {
    const [privilegios] = await sql<{ anon: boolean; authenticated: boolean }[]>`
      select has_function_privilege('anon', 'public.trigger_jobs_worker()', 'EXECUTE') as anon,
             has_function_privilege('authenticated', 'public.trigger_jobs_worker()', 'EXECUTE') as authenticated`;
    expect(privilegios).toEqual({ anon: false, authenticated: false });
  });

  it.each(["anon", "authenticated"])("o papel %s não consegue executar a função (42501)", async (papel) => {
    const erro = await captureError(
      sql.begin(async (tx) => {
        await tx.unsafe(`set local role ${papel}`);
        await tx`select public.trigger_jobs_worker()`;
      }),
    );
    expect(erro?.code).toBe("42501");
  });
});
