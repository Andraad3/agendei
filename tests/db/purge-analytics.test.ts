/**
 * E5: retenção do analytics. O job purge_analytics_events apaga eventos com mais de 400 dias e se
 * reagenda para 24 h depois, com uma chave de idempotência por dia.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  agendarPurgeAnalytics,
  chaveDeIdempotenciaDaPurge,
  createPurgeAnalyticsHandler,
  TIPO_PURGE_ANALYTICS,
} from "@/lib/jobs/handlers/purge-analytics";
import type { JobRow } from "@/lib/jobs/worker";
import {
  type Fixture,
  type Owner,
  type Sql,
  connectAdmin,
  connectAs,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
} from "./helpers";

const DIA_MS = 24 * 60 * 60 * 1000;

describe("job purge_analytics_events", () => {
  let admin: Sql;
  let worker: Sql;
  let dono: Owner;
  let f: Fixture;
  const AGORA = new Date("2099-01-10T12:00:00.000Z");

  beforeAll(async () => {
    admin = connectAdmin(2);
    worker = connectAs("agendei_worker", 2);
    dono = await createOwner(admin, "purge");
    f = await createFixture(admin, dono.id);
  });

  afterAll(async () => {
    await admin`delete from public.jobs where type = ${TIPO_PURGE_ANALYTICS} and idempotency_key like ${`${TIPO_PURGE_ANALYTICS}:2099-%`}`;
    await deleteBusinesses(admin, [f.businessId]);
    await deleteOwner(admin, dono.id);
    await admin.end({ timeout: 5 });
    await worker.end({ timeout: 5 });
  });

  function job(): JobRow {
    return {
      id: randomBytes(16).toString("hex"),
      type: TIPO_PURGE_ANALYTICS,
      payload: {},
      idempotency_key: chaveDeIdempotenciaDaPurge(AGORA),
      attempts: 1,
      max_attempts: 5,
      run_at: AGORA,
    };
  }

  it("apaga o que passou de 400 dias e mantém o recente", async () => {
    const velho = randomBytes(16).toString("hex");
    const recente = randomBytes(16).toString("hex");
    // Insere com relógio real (agora de verdade); a purga usa now() do banco.
    await admin`
      insert into public.analytics_events (business_id, kind, visitor_id, occurred_at)
      values (${f.businessId}::uuid, 'page_view', ${velho}, now() - interval '401 days'),
             (${f.businessId}::uuid, 'page_view', ${recente}, now() - interval '399 days')`;

    await createPurgeAnalyticsHandler({ sql: worker, agora: () => AGORA })(job());

    const [velhoN] = await admin<{ n: number }[]>`select count(*)::int as n from public.analytics_events where visitor_id = ${velho}`;
    const [recenteN] = await admin<{ n: number }[]>`select count(*)::int as n from public.analytics_events where visitor_id = ${recente}`;
    expect(velhoN.n).toBe(0);
    expect(recenteN.n).toBe(1);
  });

  it("reagenda a próxima execução para 24 h depois, com a chave do dia seguinte", async () => {
    await createPurgeAnalyticsHandler({ sql: worker, agora: () => AGORA })(job());
    const chave = chaveDeIdempotenciaDaPurge(new Date(AGORA.getTime() + DIA_MS));
    const [linha] = await admin<{ run_at: Date; type: string }[]>`
      select run_at, type from public.jobs where idempotency_key = ${chave}`;
    expect(linha.type).toBe(TIPO_PURGE_ANALYTICS);
    expect(linha.run_at.getTime()).toBe(AGORA.getTime() + DIA_MS);
  });

  it("rodar de novo no mesmo dia não duplica o agendamento", async () => {
    await createPurgeAnalyticsHandler({ sql: worker, agora: () => AGORA })(job());
    await createPurgeAnalyticsHandler({ sql: worker, agora: () => AGORA })(job());
    const chave = chaveDeIdempotenciaDaPurge(new Date(AGORA.getTime() + DIA_MS));
    const [linha] = await admin<{ n: number }[]>`select count(*)::int as n from public.jobs where idempotency_key = ${chave}`;
    expect(linha.n).toBe(1);
  });

  it("o worker agenda a purge do dia ao subir, sem duplicar", async () => {
    const hoje = new Date("2099-02-01T08:00:00.000Z");
    const primeira = await agendarPurgeAnalytics(worker, hoje);
    const segunda = await agendarPurgeAnalytics(worker, hoje);
    expect(primeira).toBe(true);
    expect(segunda).toBe(false);
    await admin`delete from public.jobs where idempotency_key = ${chaveDeIdempotenciaDaPurge(hoje)}`;
  });
});
