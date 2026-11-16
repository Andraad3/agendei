import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type Fixture,
  type Owner,
  type Sql,
  type Tx,
  captureError,
  connectAdmin,
  connectApp,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
  withAnon,
  withOwner,
  withStaff,
} from "./helpers";
import { gerarTokenConvite, hashTokenConvite, validadeDoConvite } from "@/lib/profissional/convite";

// Contas de profissional (E1, db/migrations/0009_staff_accounts.sql). O profissional conecta como
// agendei_app e troca para agendei_staff com withStaff: o isolamento vem do PAPEL (grants de coluna
// e policies), não da consulta. Por isso os testes chamam SQL direto e esperam o erro do banco.

const SQLSTATE_PERMISSAO = "42501";

describe("profissional: isolamento pelo papel agendei_staff", () => {
  let admin: Sql;
  let pool: Sql;
  let donoA: Owner;
  let donoB: Owner;
  let fA: Fixture;
  let fB: Fixture;
  let contaZe: { id: string; email: string };
  let contaCarlos: { id: string; email: string };
  let contaSemVinculo: { id: string; email: string };
  let reservaZe: string;
  let reservaCarlos: string;
  let reservaB: string;
  let bloqueioCarlos: string;
  let bloqueioB: string;
  const businessIds: string[] = [];
  const userIds: string[] = [];

  const comoZe = <T>(fn: (tx: Tx) => PromiseLike<T> | T) => withStaff(contaZe.id, fn, pool);
  const comoCarlos = <T>(fn: (tx: Tx) => PromiseLike<T> | T) => withStaff(contaCarlos.id, fn, pool);

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(4);
    donoA = await createOwner(admin, "staff-dono-a");
    donoB = await createOwner(admin, "staff-dono-b");
    fA = await createFixture(admin, donoA.id);
    fB = await createFixture(admin, donoB.id);
    businessIds.push(fA.businessId, fB.businessId);
    userIds.push(donoA.id, donoB.id);

    contaZe = await vincularConta(admin, fA.staffId);
    contaCarlos = await vincularConta(admin, fA.staff2Id);
    const semVinculo = await criarUsuario(admin);
    contaSemVinculo = semVinculo;
    userIds.push(contaZe.id, contaCarlos.id, semVinculo.id);
    // B tem um profissional sem conta: ninguém de A deve enxergar nada dele.

    const [rZe] = await createBooking(admin, fA, "2035-06-11T10:00:00-03:00", { email: "cliente-ze@example.test" });
    reservaZe = rZe.id;
    const [rCarlos] = await createBooking(admin, { ...fA, staffId: fA.staff2Id }, "2035-06-11T10:00:00-03:00", { email: "cliente-carlos@example.test" });
    reservaCarlos = rCarlos.id;
    const [rB] = await createBooking(admin, fB, "2035-06-11T10:00:00-03:00", { email: "cliente-b@example.test" });
    reservaB = rB.id;

    const [bC] = await admin<{ id: string }[]>`
      insert into public.time_off (staff_id, period)
      values (${fA.staff2Id}, tstzrange('2035-06-12T10:00:00-03:00'::timestamptz, '2035-06-12T11:00:00-03:00'::timestamptz, '[)'))
      returning id`;
    bloqueioCarlos = bC.id;
    const [bB] = await admin<{ id: string }[]>`
      insert into public.time_off (staff_id, period)
      values (${fB.staffId}, tstzrange('2035-06-12T10:00:00-03:00'::timestamptz, '2035-06-12T11:00:00-03:00'::timestamptz, '[)'))
      returning id`;
    bloqueioB = bB.id;
  });

  afterAll(async () => {
    await deleteBusinesses(admin, businessIds);
    for (const id of userIds) await deleteOwner(admin, id);
    await admin.end();
    await pool.end();
  });

  describe("leitura das reservas", () => {
    it("Zé enxerga a própria reserva (controle positivo)", async () => {
      const linhas = await comoZe((tx) => tx<{ id: string }[]>`select id from public.bookings`);
      expect(linhas.map((l) => l.id)).toEqual([reservaZe]);
    });

    it("Zé não enxerga a reserva do colega do mesmo negócio nem a de outro negócio", async () => {
      const linhas = await comoZe((tx) => tx<{ id: string }[]>`select id from public.bookings`);
      const ids = linhas.map((l) => l.id);
      expect(ids).not.toContain(reservaCarlos);
      expect(ids).not.toContain(reservaB);
    });

    it("pelo id, a reserva do colega não aparece (RLS filtra, não dá erro)", async () => {
      const linhas = await comoZe((tx) => tx`select id from public.bookings where id = ${reservaCarlos}::uuid`);
      expect(linhas).toHaveLength(0);
    });

    it("não lê customer_email (coluna sem grant): select direto e select *", async () => {
      const direto = await captureError(comoZe((tx) => tx`select customer_email from public.bookings`));
      expect(direto?.code).toBe(SQLSTATE_PERMISSAO);
      const tudo = await captureError(comoZe((tx) => tx`select * from public.bookings`));
      expect(tudo?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("não cria, altera nem apaga reservas", async () => {
      const ins = await captureError(
        comoZe((tx) => tx`insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period)
          values (${fA.businessId}, ${fA.staffId}, ${fA.serviceId}, 'x', 'x@example.test', '1', tstzrange('2035-07-01 10:00+00', '2035-07-01 10:30+00'))`),
      );
      expect(ins?.code).toBe(SQLSTATE_PERMISSAO);
      const upd = await captureError(comoZe((tx) => tx`update public.bookings set customer_name = 'x' where id = ${reservaZe}::uuid`));
      expect(upd?.code).toBe(SQLSTATE_PERMISSAO);
      const del = await captureError(comoZe((tx) => tx`delete from public.bookings where id = ${reservaZe}::uuid`));
      expect(del?.code).toBe(SQLSTATE_PERMISSAO);
    });
  });

  describe("negócio, serviços e equipe", () => {
    it("lê o próprio negócio nas colunas da página e não lê owner_id", async () => {
      const linhas = await comoZe((tx) => tx<{ id: string; name: string; accent_color: string }[]>`
        select id, name, slug, timezone, accent_color from public.businesses`);
      expect(linhas.map((l) => l.id)).toEqual([fA.businessId]);
      const owner = await captureError(comoZe((tx) => tx`select owner_id from public.businesses`));
      expect(owner?.code).toBe(SQLSTATE_PERMISSAO);
      const tudo = await captureError(comoZe((tx) => tx`select * from public.businesses`));
      expect(tudo?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("não lê o negócio de outro dono", async () => {
      const linhas = await comoZe((tx) => tx`select id from public.businesses where id = ${fB.businessId}::uuid`);
      expect(linhas).toHaveLength(0);
    });

    it("lê só a própria linha de staff, sem ver o e-mail do colega", async () => {
      const linhas = await comoZe((tx) => tx<{ id: string; email: string | null }[]>`select id, email from public.staff`);
      expect(linhas.map((l) => l.id)).toEqual([fA.staffId]);
      expect(linhas[0].email).toBe(contaZe.email);
      const sem = await comoZe((tx) => tx<{ id: string }[]>`select id from public.staff where id = ${fA.staff2Id}::uuid`);
      expect(sem).toHaveLength(0);
    });

    it("não vê user_id dos outros profissionais (nem a coluna)", async () => {
      const coluna = await captureError(comoZe((tx) => tx`select user_id from public.staff`));
      expect(coluna?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("lê serviços do negócio (nome e duração), mas não altera serviços nem horários", async () => {
      const linhas = await comoZe((tx) => tx<{ id: string }[]>`select id, name, duration_minutes from public.services`);
      expect(linhas.map((l) => l.id).sort()).toEqual([fA.serviceId, fA.service2Id].sort());
      const preco = await captureError(comoZe((tx) => tx`select price_cents from public.services`));
      expect(preco?.code).toBe(SQLSTATE_PERMISSAO);
      const upd = await captureError(comoZe((tx) => tx`update public.services set name = 'x'`));
      expect(upd?.code).toBe(SQLSTATE_PERMISSAO);
      const ins = await captureError(comoZe((tx) => tx`insert into public.services (business_id, name, duration_minutes) values (${fA.businessId}, 'x', 10)`));
      expect(ins?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("não lê vínculos de serviço (staff_services), nem de outros nem do próprio", async () => {
      const linhas = await captureError(comoZe((tx) => tx`select * from public.staff_services`));
      expect(linhas?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("horários: só lê os próprios e não escreve", async () => {
      const linhas = await comoZe((tx) => tx<{ staff_id: string }[]>`select staff_id from public.working_hours`);
      expect(new Set(linhas.map((l) => l.staff_id))).toEqual(new Set([fA.staffId]));
      const upd = await captureError(comoZe((tx) => tx`update public.working_hours set weekday = weekday`));
      expect(upd?.code).toBe(SQLSTATE_PERMISSAO);
      const ins = await captureError(comoZe((tx) => tx`insert into public.working_hours (staff_id, weekday, start_time, end_time) values (${fA.staffId}, 1, '08:00', '09:00')`));
      expect(ins?.code).toBe(SQLSTATE_PERMISSAO);
      const del = await captureError(comoZe((tx) => tx`delete from public.working_hours`));
      expect(del?.code).toBe(SQLSTATE_PERMISSAO);
    });
  });

  describe("bloqueios (time_off)", () => {
    it("lê só os próprios bloqueios", async () => {
      const linhas = await comoZe((tx) => tx<{ id: string }[]>`select id from public.time_off`);
      expect(linhas).toHaveLength(0);
      const deCarlos = await comoCarlos((tx) => tx<{ id: string }[]>`select id from public.time_off`);
      expect(deCarlos.map((l) => l.id)).toEqual([bloqueioCarlos]);
    });

    it("cria bloqueio para si (controle positivo) e apaga o próprio", async () => {
      const [criado] = await comoZe((tx) => tx<{ id: string }[]>`
        insert into public.time_off (staff_id, period)
        values (${fA.staffId}, tstzrange('2035-06-13 12:00-03', '2035-06-13 13:00-03', '[)'))
        returning id`);
      expect(criado.id).toBeTruthy();
      const apagados = await comoZe((tx) => tx<{ id: string }[]>`delete from public.time_off where id = ${criado.id}::uuid returning id`);
      expect(apagados).toHaveLength(1);
    });

    it("não cria bloqueio no nome de outro profissional do mesmo negócio", async () => {
      const erro = await captureError(comoZe((tx) => tx`
        insert into public.time_off (staff_id, period)
        values (${fA.staff2Id}, tstzrange('2035-06-14 12:00-03', '2035-06-14 13:00-03', '[)'))`));
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("não cria nem apaga bloqueio do negócio de outro dono", async () => {
      const erro = await captureError(comoZe((tx) => tx`
        insert into public.time_off (staff_id, period)
        values (${fB.staffId}, tstzrange('2035-06-14 12:00-03', '2035-06-14 13:00-03', '[)'))`));
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);

      const apagados = await comoZe((tx) => tx<{ id: string }[]>`delete from public.time_off where id = ${bloqueioB}::uuid returning id`);
      expect(apagados).toHaveLength(0);
      const apagadosColega = await comoZe((tx) => tx<{ id: string }[]>`delete from public.time_off where id = ${bloqueioCarlos}::uuid returning id`);
      expect(apagadosColega).toHaveLength(0);
    });

    it("não altera bloqueio (sem update)", async () => {
      const erro = await captureError(comoCarlos((tx) => tx`update public.time_off set period = period`));
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });
  });

  describe("tabelas que o profissional nunca toca", () => {
    it("não lê users, sessions, jobs nem staff_invites", async () => {
      for (const tabela of ["users", "sessions", "jobs", "staff_invites"]) {
        const erro = await captureError(comoZe((tx) => tx.unsafe(`select 1 from public.${tabela}`)));
        expect(erro?.code, tabela).toBe(SQLSTATE_PERMISSAO);
      }
    });

    it("não cria convite (só o dono cria)", async () => {
      const erro = await captureError(comoZe((tx) => tx`
        select app.create_staff_invite(${fA.staffId}::uuid, ${hashTokenConvite(gerarTokenConvite())}::text, ${validadeDoConvite(new Date())}::timestamptz)`));
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("não altera o próprio vínculo (user_id) nem o negócio", async () => {
      const erro = await captureError(comoZe((tx) => tx`update public.staff set user_id = null`));
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
      const negocio = await captureError(comoZe((tx) => tx`update public.businesses set name = 'x'`));
      expect(negocio?.code).toBe(SQLSTATE_PERMISSAO);
    });
  });

  describe("conta sem vínculo ou inativa", () => {
    it("conta que não é profissional não vê nada do negócio", async () => {
      const r = await withStaff(contaSemVinculo.id, async (tx) => ({
        staff: await tx`select id from public.staff`,
        bookings: await tx`select id from public.bookings`,
        businesses: await tx`select id from public.businesses`,
        services: await tx`select id from public.services`,
      }), pool);
      expect(r.staff).toHaveLength(0);
      expect(r.bookings).toHaveLength(0);
      expect(r.businesses).toHaveLength(0);
      expect(r.services).toHaveLength(0);
    });

    it("profissional desativado perde o acesso (current_staff_id devolve null)", async () => {
      await admin`update public.staff set active = false where id = ${fA.staffId}::uuid`;
      try {
        const linhas = await comoZe((tx) => tx<{ id: string }[]>`select id from public.bookings`);
        expect(linhas).toHaveLength(0);
        const [{ id }] = await comoZe((tx) => tx<{ id: string | null }[]>`select app.current_staff_id() as id`);
        expect(id).toBeNull();
      } finally {
        await admin`update public.staff set active = true where id = ${fA.staffId}::uuid`;
      }
    });

    it("o papel público (anon) não lê reservas nem bookings de ninguém (sem grant)", async () => {
      const erro = await captureError(withAnon((tx) => tx`select id from public.bookings`, pool));
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });
  });

  // Função de apoio: vincula a conta de um profissional, com e-mail único, direto no banco.
  async function vincularConta(admin: Sql, staffId: string): Promise<{ id: string; email: string }> {
    const conta = await criarUsuario(admin);
    await admin`update public.staff set email = ${conta.email}, user_id = ${conta.id}::uuid where id = ${staffId}::uuid`;
    return conta;
  }

  async function criarUsuario(admin: Sql): Promise<{ id: string; email: string }> {
    const email = `prof-${randomUUID().slice(0, 8)}@example.test`;
    const [linha] = await admin<{ id: string }[]>`
      insert into public.users (email, password_hash) values (${email}, 'hash-de-teste') returning id`;
    return { id: linha.id, email };
  }
});

describe("convite de profissional", () => {
  let admin: Sql;
  let pool: Sql;
  let dono: Owner;
  let outroDono: Owner;
  let fixture: Fixture;
  const businessIds: string[] = [];
  const userIds: string[] = [];

  const comoDono = <T>(fn: (tx: Tx) => PromiseLike<T> | T) => withOwner(dono.id, fn, pool);
  const comoOutroDono = <T>(fn: (tx: Tx) => PromiseLike<T> | T) => withOwner(outroDono.id, fn, pool);
  const anon = <T>(fn: (tx: Tx) => PromiseLike<T> | T) => withAnon(fn, pool);

  /** Define um e-mail único no Zé e devolve. O convite exige e-mail cadastrado. */
  async function emailNoZe(): Promise<string> {
    const email = `ze-${randomUUID().slice(0, 8)}@example.test`;
    await admin`update public.staff set email = ${email} where id = ${fixture.staffId}::uuid`;
    return email;
  }

  async function criarUsuario(email: string): Promise<string> {
    const [linha] = await admin<{ id: string }[]>`
      insert into public.users (email, password_hash) values (${email}, 'hash-de-teste') returning id`;
    userIds.push(linha.id);
    return linha.id;
  }

  /** Cria convite pelo dono (sem o servidor): devolve o token em claro e o id do convite. */
  async function convidar(staffId = fixture.staffId, executor: typeof comoDono = comoDono) {
    const token = gerarTokenConvite();
    const [linha] = await executor((tx) => tx<{ id: string }[]>`
      select app.create_staff_invite(${staffId}::uuid, ${hashTokenConvite(token)}::text, ${validadeDoConvite(new Date())}::timestamptz) as id`);
    return { token, id: linha.id };
  }

  const lerConvite = (token: string) =>
    anon((tx) => tx<{ staff_name: string; business_name: string; invite_email: string; account_exists: boolean }[]>`
      select staff_name, business_name, invite_email, account_exists from app.get_staff_invite(${hashTokenConvite(token)}::text)`);

  const aceitar = (token: string, userId: string) =>
    anon((tx) => tx<{ id: string }[]>`select app.accept_staff_invite(${hashTokenConvite(token)}::text, ${userId}::uuid) as id`);

  beforeAll(async () => {
    admin = connectAdmin(4);
    pool = connectApp(6);
    dono = await createOwner(admin, "convite-dono");
    outroDono = await createOwner(admin, "convite-outro");
    fixture = await createFixture(admin, dono.id);
    businessIds.push(fixture.businessId);
    userIds.push(dono.id, outroDono.id);
  });

  // Cada teste começa com o Zé sem conta e sem convites (o convite aceito o vincula de vez).
  beforeEach(async () => {
    await admin`update public.staff set user_id = null where id = ${fixture.staffId}::uuid`;
    await admin`delete from public.staff_invites where staff_id = ${fixture.staffId}::uuid`;
  });

  afterAll(async () => {
    await deleteBusinesses(admin, businessIds);
    for (const id of userIds) await deleteOwner(admin, id);
    await admin.end();
    await pool.end();
  });

  it("dono cria convite; o banco guarda só o hash (64 caracteres), nunca o token", async () => {
    const email = await emailNoZe();
    const { token, id } = await convidar();
    const [linha] = await admin<{ token_hash: string; expires_at: Date }[]>`
      select token_hash, expires_at from public.staff_invites where id = ${id}::uuid`;
    expect(linha.token_hash).toBe(hashTokenConvite(token));
    expect(linha.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(linha)).not.toContain(token);
    const visivel = await lerConvite(token);
    expect(visivel).toEqual([
      { staff_name: "Zé", business_name: `Negócio ${fixture.slug}`, invite_email: email, account_exists: false },
    ]);
  });

  it("um convite novo invalida o anterior do mesmo profissional", async () => {
    await emailNoZe();
    const primeiro = await convidar();
    const segundo = await convidar();
    expect(await lerConvite(primeiro.token)).toHaveLength(0);
    expect(await lerConvite(segundo.token)).toHaveLength(1);
  });

  it("dono de outro negócio não cria convite para o profissional alheio", async () => {
    await emailNoZe();
    const erro = await captureError(convidar(fixture.staffId, comoOutroDono));
    expect(erro?.hint).toBe("not_owner");
  });

  it("sem e-mail no cadastro, o convite não é criado", async () => {
    await admin`update public.staff set email = null where id = ${fixture.staff2Id}::uuid`;
    const erro = await captureError(convidar(fixture.staff2Id));
    expect(erro?.hint).toBe("staff_without_email");
  });

  it("convite expirado não aparece nem é aceito", async () => {
    const email = await emailNoZe();
    const { token, id } = await convidar();
    await admin`update public.staff_invites set expires_at = now() - interval '1 minute' where id = ${id}::uuid`;
    expect(await lerConvite(token)).toHaveLength(0);
    const userId = await criarUsuario(email);
    const erro = await captureError(aceitar(token, userId));
    expect(erro?.hint).toBe("invite_invalid");
  });

  it("convite com e-mail de outra conta é rejeitado e continua válido", async () => {
    await emailNoZe();
    const { token } = await convidar();
    const outro = await criarUsuario(`outro-${randomUUID().slice(0, 8)}@example.test`);
    const erro = await captureError(aceitar(token, outro));
    expect(erro?.hint).toBe("email_mismatch");
    expect(await lerConvite(token)).toHaveLength(1);
  });

  it("aceitar com o e-mail certo vincula a conta e marca o convite como usado (uso único)", async () => {
    const email = await emailNoZe();
    const { token } = await convidar();
    const userId = await criarUsuario(email);
    const [aceito] = await aceitar(token, userId);
    expect(aceito.id).toBe(fixture.staffId);
    const [linha] = await admin<{ user_id: string }[]>`select user_id from public.staff where id = ${fixture.staffId}::uuid`;
    expect(linha.user_id).toBe(userId);
    expect(await lerConvite(token)).toHaveLength(0);
    const erro = await captureError(aceitar(token, userId));
    expect(erro?.hint).toBe("invite_invalid");
  });

  it("duas aceitações concorrentes do mesmo convite: exatamente uma passa", async () => {
    const email = await emailNoZe();
    const { token } = await convidar();
    const userId = await criarUsuario(email);
    const resultados = await Promise.allSettled(Array.from({ length: 8 }, () => aceitar(token, userId)));
    const ok = resultados.filter((r) => r.status === "fulfilled");
    const falhas = resultados.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(falhas).toHaveLength(7);
    for (const f of falhas) expect((f.reason as { hint?: string }).hint).toBe("invite_invalid");
  });

  it("conta que já é profissional de outro negócio não aceita (already_staff)", async () => {
    const outraFixture = await createFixture(admin, outroDono.id);
    businessIds.push(outraFixture.businessId);
    const email = await emailNoZe();
    const userId = await criarUsuario(email);
    await admin`update public.staff set user_id = ${userId}::uuid where id = ${outraFixture.staffId}::uuid`;
    const { token } = await convidar();
    const erro = await captureError(aceitar(token, userId));
    expect(erro?.hint).toBe("already_staff");
  });

  it("consulta do convite informa se a conta já existe (para pedir a senha em vez de cadastrar)", async () => {
    const email = await emailNoZe();
    await criarUsuario(email);
    const { token } = await convidar();
    const [linha] = await lerConvite(token);
    expect(linha.account_exists).toBe(true);
  });

  it("dono revoga o acesso: some o vínculo e as sessões da conta são apagadas", async () => {
    const email = await emailNoZe();
    const userId = await criarUsuario(email);
    const { token } = await convidar();
    await aceitar(token, userId);
    await admin`insert into public.sessions (id_hash, user_id, expires_at) values (${Buffer.alloc(32, 7)}, ${userId}::uuid, now() + interval '1 day')`;

    await comoDono((tx) => tx`select app.revoke_staff_access(${fixture.staffId}::uuid)`);

    const [linha] = await admin<{ user_id: string | null }[]>`select user_id from public.staff where id = ${fixture.staffId}::uuid`;
    expect(linha.user_id).toBeNull();
    const [sessoes] = await admin<{ n: number }[]>`select count(*)::int as n from public.sessions where user_id = ${userId}::uuid`;
    expect(sessoes.n).toBe(0);
    const linhas = await withStaff(userId, (tx) => tx`select id from public.bookings`, pool);
    expect(linhas).toHaveLength(0);
  });

  it("revogar não apaga as sessões de quem também é dono de negócio", async () => {
    const email = await emailNoZe();
    const userId = await criarUsuario(email);
    // A conta também é dona de outro negócio: a sessão do painel do dono continua valendo.
    const doNegocioDaConta = await createFixture(admin, userId);
    businessIds.push(doNegocioDaConta.businessId);
    const { token } = await convidar();
    await aceitar(token, userId);
    await admin`insert into public.sessions (id_hash, user_id, expires_at) values (${Buffer.alloc(32, 9)}, ${userId}::uuid, now() + interval '1 day')`;
    await comoDono((tx) => tx`select app.revoke_staff_access(${fixture.staffId}::uuid)`);
    const [sessoes] = await admin<{ n: number }[]>`select count(*)::int as n from public.sessions where user_id = ${userId}::uuid`;
    expect(sessoes.n).toBe(1);
  });

  it("dono de outro negócio não revoga o acesso do profissional alheio", async () => {
    const email = await emailNoZe();
    const userId = await criarUsuario(email);
    const { token } = await convidar();
    await aceitar(token, userId);
    const erro = await captureError(comoOutroDono((tx) => tx`select app.revoke_staff_access(${fixture.staffId}::uuid)`));
    expect(erro?.hint).toBe("not_owner");
    const [linha] = await admin<{ user_id: string | null }[]>`select user_id from public.staff where id = ${fixture.staffId}::uuid`;
    expect(linha.user_id).toBe(userId);
  });

  it("o dono não grava user_id direto no profissional (vínculo só pelo convite)", async () => {
    const erro = await captureError(comoDono((tx) => tx`update public.staff set user_id = null where id = ${fixture.staffId}::uuid`));
    expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
  });

  it("o estado de acesso mostra COM ACESSO, CONVITE ENVIADO e SEM ACESSO", async () => {
    const donoS = await createOwner(admin, "convite-estado");
    userIds.push(donoS.id);
    const s = await createFixture(admin, donoS.id);
    businessIds.push(s.businessId);
    const comoDonoS = <T>(fn: (tx: Tx) => PromiseLike<T> | T) => withOwner(donoS.id, fn, pool);
    const estados = async () => {
      const linhas = await comoDonoS((tx) => tx<{ staff_id: string; has_account: boolean; invite_pending: boolean }[]>`
        select staff_id, has_account, invite_pending from app.staff_access_status(${s.businessId}::uuid)`);
      return Object.fromEntries(linhas.map((l) => [l.staff_id, l.has_account ? "com" : l.invite_pending ? "convite" : "sem"]));
    };
    expect((await estados())[s.staffId]).toBe("sem");
    const email = `st-${randomUUID().slice(0, 8)}@example.test`;
    await admin`update public.staff set email = ${email} where id = ${s.staffId}::uuid`;
    await comoDonoS((tx) => tx`select app.create_staff_invite(${s.staffId}::uuid, ${hashTokenConvite(gerarTokenConvite())}::text, ${validadeDoConvite(new Date())}::timestamptz)`);
    expect((await estados())[s.staffId]).toBe("convite");
    const userId = await criarUsuario(email);
    await admin`update public.staff set user_id = ${userId}::uuid where id = ${s.staffId}::uuid`;
    expect((await estados())[s.staffId]).toBe("com");
  });
});
