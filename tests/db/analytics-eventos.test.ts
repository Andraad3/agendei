/**
 * E5: tabela analytics_events, app.record_event (anon) e a leitura pelo dono.
 * Cobre as regras de gravação (slug, serviço, passo, dedup, teto), o isolamento entre donos e
 * profissionais e a sessão que identifica a casa (dono ou profissional).
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Fixture,
  type Owner,
  type Sql,
  captureError,
  connectAdmin,
  connectApp,
  connectAs,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
  withAnon,
  withOwner,
  withStaff,
} from "./helpers";

const SQLSTATE_PERMISSAO = "42501";
const SQLSTATE_CHECK = "23514";

const visitante = () => randomBytes(16).toString("hex");

describe("analytics_events: gravação pelo anon e leitura pelo dono", () => {
  let admin: Sql;
  let pool: Sql;
  let donoA: Owner;
  let donoB: Owner;
  let a: Fixture;
  let b: Fixture;
  const outrosDonos: string[] = [];

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(2);
    donoA = await createOwner(admin, "evt-a");
    donoB = await createOwner(admin, "evt-b");
    a = await createFixture(admin, donoA.id);
    b = await createFixture(admin, donoB.id);
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [a.businessId, b.businessId]);
    await deleteOwner(admin, donoA.id);
    await deleteOwner(admin, donoB.id);
    for (const id of outrosDonos) await deleteOwner(admin, id);
    await admin.end({ timeout: 5 });
    await pool.end({ timeout: 5 });
  });

  /** Chama app.record_event como o endpoint faz: papel agendei_anon. */
  function registrar(
    slug: string,
    kind: string,
    serviceId: string | null,
    step: string | null,
    visitorId: string,
  ) {
    return withAnon(
      (tx) => tx`select app.record_event(${slug}::text, ${kind}::text, ${serviceId}::uuid, ${step}::text, ${visitorId}::text)`,
      pool,
    );
  }

  async function eventosDoVisitante(visitorId: string): Promise<number> {
    const [linha] = await admin<{ n: number }[]>`
      select count(*)::int as n from public.analytics_events where visitor_id = ${visitorId}`;
    return linha.n;
  }

  describe("permissões", () => {
    it("anon não lê analytics_events", async () => {
      const erro = await captureError(
        withAnon((tx) => tx`select count(*) from public.analytics_events`, pool),
      );
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("anon não insere direto na tabela", async () => {
      const erro = await captureError(
        withAnon(
          (tx) => tx`insert into public.analytics_events (business_id, kind, visitor_id)
                     values (${a.businessId}::uuid, 'page_view', ${visitante()})`,
          pool,
        ),
      );
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("profissional (agendei_staff) não lê os eventos do negócio", async () => {
      const conta = await criarUsuario(admin);
      await admin`update public.staff set user_id = ${conta}::uuid where id = ${a.staffId}::uuid`;
      const erro = await captureError(
        withStaff(conta, (tx) => tx`select count(*) from public.analytics_events`, pool),
      );
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
      await admin`update public.staff set user_id = null where id = ${a.staffId}::uuid`;
      await admin`delete from public.users where id = ${conta}::uuid`;
    });

    it("worker não lê os eventos", async () => {
      const worker = connectAs("agendei_worker", 1);
      try {
        const erro = await captureError(worker`select count(*) from public.analytics_events`);
        expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
      } finally {
        await worker.end({ timeout: 5 });
      }
    });
  });

  describe("app.record_event", () => {
    it("grava um page_view válido", async () => {
      const v = visitante();
      await registrar(a.slug, "page_view", null, null, v);
      expect(await eventosDoVisitante(v)).toBe(1);
    });

    it("slug inexistente: não grava e não dá erro", async () => {
      const v = visitante();
      const erro = await captureError(registrar("nao-existe-" + randomUUID().slice(0, 8), "page_view", null, null, v));
      expect(erro).toBeNull();
      expect(await eventosDoVisitante(v)).toBe(0);
    });

    it("serviço de outro negócio: não grava", async () => {
      const v = visitante();
      await registrar(a.slug, "service_click", b.serviceId, null, v);
      expect(await eventosDoVisitante(v)).toBe(0);
    });

    it("serviço inativo: não grava", async () => {
      const v = visitante();
      await admin`update public.services set active = false where id = ${a.service2Id}::uuid`;
      try {
        await registrar(a.slug, "service_click", a.service2Id, null, v);
        expect(await eventosDoVisitante(v)).toBe(0);
      } finally {
        await admin`update public.services set active = true where id = ${a.service2Id}::uuid`;
      }
    });

    it("serviço ativo do próprio negócio: grava o clique", async () => {
      const v = visitante();
      await registrar(a.slug, "service_click", a.serviceId, null, v);
      expect(await eventosDoVisitante(v)).toBe(1);
    });

    it("service_click sem serviço: não grava", async () => {
      const v = visitante();
      await registrar(a.slug, "service_click", null, null, v);
      expect(await eventosDoVisitante(v)).toBe(0);
    });

    it("step_view sem passo, ou passo em outro tipo: não grava", async () => {
      const v = visitante();
      await registrar(a.slug, "step_view", null, null, v);
      await registrar(a.slug, "page_view", null, "dia", v);
      await registrar(a.slug, "step_view", null, "pagamento", v);
      expect(await eventosDoVisitante(v)).toBe(0);
    });

    it("tipo desconhecido e visitor_id fora do formato: não grava", async () => {
      const v = visitante();
      await registrar(a.slug, "login", null, null, v);
      await registrar(a.slug, "page_view", null, null, "NAO-E-HEX");
      expect(await eventosDoVisitante(v)).toBe(0);
    });

    it("step_view com passo válido: grava", async () => {
      const v = visitante();
      await registrar(a.slug, "step_view", a.serviceId, "dados", v);
      const [linha] = await admin<{ step: string }[]>`select step from public.analytics_events where visitor_id = ${v}`;
      expect(linha.step).toBe("dados");
    });
  });

  describe("dedup de 30 minutos (page_view e step_view)", () => {
    it("o mesmo page_view do mesmo visitante em 30 min grava uma vez só", async () => {
      const v = visitante();
      await registrar(a.slug, "page_view", null, null, v);
      await registrar(a.slug, "page_view", null, null, v);
      expect(await eventosDoVisitante(v)).toBe(1);
    });

    it("depois de 30 min, o mesmo page_view grava de novo", async () => {
      const v = visitante();
      await registrar(a.slug, "page_view", null, null, v);
      await admin`update public.analytics_events set occurred_at = now() - interval '31 minutes'
                  where visitor_id = ${v}`;
      await registrar(a.slug, "page_view", null, null, v);
      expect(await eventosDoVisitante(v)).toBe(2);
    });

    it("step_view repetido em 30 min grava uma vez; outro passo grava", async () => {
      const v = visitante();
      await registrar(a.slug, "step_view", a.serviceId, "dados", v);
      await registrar(a.slug, "step_view", a.serviceId, "dados", v);
      await registrar(a.slug, "step_view", a.serviceId, "dia", v);
      expect(await eventosDoVisitante(v)).toBe(2);
    });

    it("cliques não entram no dedup: três cliques no mesmo serviço gravam três vezes", async () => {
      const v = visitante();
      for (let i = 0; i < 3; i++) await registrar(a.slug, "service_click", a.serviceId, null, v);
      expect(await eventosDoVisitante(v)).toBe(3);
    });
  });

  describe("teto de 300 eventos por visitante e negócio por hora", () => {
    it("ao chegar a 300 na última hora, o próximo é descartado em silêncio", async () => {
      const v = visitante();
      await admin`
        insert into public.analytics_events (business_id, kind, visitor_id)
        select ${a.businessId}::uuid, 'share_click', ${v} from generate_series(1, 300)`;
      const erro = await captureError(registrar(a.slug, "share_click", null, null, v));
      expect(erro).toBeNull();
      expect(await eventosDoVisitante(v)).toBe(300);
    });

    it("o teto é por visitante: outro visitante ainda grava", async () => {
      const outro = visitante();
      await registrar(a.slug, "share_click", null, null, outro);
      expect(await eventosDoVisitante(outro)).toBe(1);
    });

    it("eventos com mais de uma hora não contam para o teto", async () => {
      const v = visitante();
      await admin`
        insert into public.analytics_events (business_id, kind, visitor_id, occurred_at)
        select ${a.businessId}::uuid, 'share_click', ${v}, now() - interval '2 hours'
          from generate_series(1, 300)`;
      await registrar(a.slug, "share_click", null, null, v);
      expect(await eventosDoVisitante(v)).toBe(301);
    });
  });

  describe("leitura pelo dono (RLS)", () => {
    it("dono A lê os eventos do próprio negócio, não os de B", async () => {
      const vA = visitante();
      const vB = visitante();
      await registrar(a.slug, "page_view", null, null, vA);
      await registrar(b.slug, "page_view", null, null, vB);

      const linhas = await withOwner(
        donoA.id,
        (tx) => tx<{ visitor_id: string }[]>`select visitor_id from public.analytics_events where visitor_id in (${vA}, ${vB})`,
        pool,
      );
      expect(linhas.map((l) => l.visitor_id)).toEqual([vA]);
    });

    it("dono A não consegue escrever nos eventos (sem insert, update ou delete)", async () => {
      const erro = await captureError(
        withOwner(donoA.id, (tx) => tx`delete from public.analytics_events`, pool),
      );
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });
  });

  describe("service_click e exclusão do serviço", () => {
    it("trigger: service_click sem serviço não entra direto na tabela (regra do banco)", async () => {
      const erro = await captureError(
        admin`insert into public.analytics_events (business_id, kind, visitor_id)
              values (${a.businessId}::uuid, 'service_click', ${visitante()})`,
      );
      expect(erro?.code).toBe(SQLSTATE_CHECK);
    });

    it("excluir o serviço deixa os cliques com service_id null (o evento continua)", async () => {
      const serv = await admin<{ id: string }[]>`
        insert into public.services (business_id, name, duration_minutes, price_cents)
        values (${a.businessId}::uuid, 'Temporário', 15, 1000) returning id`;
      const v = visitante();
      await registrar(a.slug, "service_click", serv[0].id, null, v);
      await admin`delete from public.services where id = ${serv[0].id}::uuid`;
      const [linha] = await admin<{ kind: string; service_id: string | null }[]>`
        select kind, service_id from public.analytics_events where visitor_id = ${v}`;
      expect(linha.kind).toBe("service_click");
      expect(linha.service_id).toBeNull();
    });
  });

  describe("app.visitante_da_casa (sessão do dono ou do profissional)", () => {
    /** Cria uma sessão válida para o usuário e devolve o hash do token (o que o cookie carrega). */
    async function criarSessao(userId: string, expiraEm = "1 day"): Promise<Buffer> {
      const token = randomBytes(32).toString("base64url");
      const hash = createHash("sha256").update(token).digest();
      await admin`
        insert into public.sessions (id_hash, user_id, expires_at)
        values (${hash}, ${userId}::uuid, now() + ${expiraEm}::interval)`;
      return hash;
    }

    function ehDaCasa(hash: Buffer, slug: string) {
      return withAnon(
        (tx) => tx<{ ok: boolean }[]>`select app.visitante_da_casa(${hash}::bytea, ${slug}::text) as ok`,
        pool,
      ).then((linhas) => linhas[0].ok);
    }

    it("sessão do dono do negócio: é da casa", async () => {
      const hash = await criarSessao(donoA.id);
      expect(await ehDaCasa(hash, a.slug)).toBe(true);
    });

    it("sessão do dono de OUTRO negócio: não é da casa", async () => {
      const hash = await criarSessao(donoA.id);
      expect(await ehDaCasa(hash, b.slug)).toBe(false);
    });

    it("sessão de um profissional vinculado ao negócio: é da casa", async () => {
      const conta = await criarUsuario(admin);
      await admin`update public.staff set user_id = ${conta}::uuid where id = ${a.staff2Id}::uuid`;
      const hash = await criarSessao(conta);
      expect(await ehDaCasa(hash, a.slug)).toBe(true);
      await admin`update public.staff set user_id = null where id = ${a.staff2Id}::uuid`;
      await admin`delete from public.users where id = ${conta}::uuid`;
    });

    it("sessão expirada ou inexistente: não é da casa", async () => {
      const expirada = await criarSessao(donoA.id, "-1 minute");
      expect(await ehDaCasa(expirada, a.slug)).toBe(false);
      expect(await ehDaCasa(createHash("sha256").update("nada").digest(), a.slug)).toBe(false);
    });

    it("não renova a sessão (last_seen_at e expires_at ficam como estavam)", async () => {
      const hash = await criarSessao(donoA.id);
      const antes = await admin<{ expires_at: Date; last_seen_at: Date }[]>`
        select expires_at, last_seen_at from public.sessions where id_hash = ${hash}`;
      await ehDaCasa(hash, a.slug);
      const depois = await admin<{ expires_at: Date; last_seen_at: Date }[]>`
        select expires_at, last_seen_at from public.sessions where id_hash = ${hash}`;
      expect(depois[0].expires_at.getTime()).toBe(antes[0].expires_at.getTime());
      expect(depois[0].last_seen_at.getTime()).toBe(antes[0].last_seen_at.getTime());
    });
  });

  /** Usuário mínimo para vincular a um profissional (a senha não é usada nestes testes). */
  async function criarUsuario(sql: Sql): Promise<string> {
    const [linha] = await sql<{ id: string }[]>`
      insert into public.users (email, password_hash)
      values (${`evt-${randomUUID().slice(0, 8)}@example.test`}, 'hash-de-teste')
      returning id`;
    return linha.id;
  }
});
