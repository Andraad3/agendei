import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
} from "./helpers";

// RLS e papéis. O app conecta como agendei_app; cada teste escolhe o papel com SET LOCAL ROLE
// (withAnon / withOwner). Dono A nunca enxerga nem altera nada do negócio do dono B.

const OWN_TABLES_WITH_BUSINESS_ID = ["businesses", "staff", "services", "bookings"] as const;

describe("RLS: isolamento entre donos", () => {
  let admin: Sql;
  let pool: Sql;
  let ownerA: Owner;
  let ownerB: Owner;
  let fA: Fixture;
  let fB: Fixture;
  let bookingIdB: string;
  let timeOffIdB: string;
  let jobId: string;
  const businessIds: string[] = [];

  const comA = <T>(fn: (tx: Tx) => PromiseLike<T>) => withOwner(ownerA.id, fn, pool);
  const anon = <T>(fn: (tx: Tx) => PromiseLike<T>) => withAnon(fn, pool);

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(4);
    ownerA = await createOwner(admin, "rls-a");
    ownerB = await createOwner(admin, "rls-b");
    fA = await createFixture(admin, ownerA.id);
    fB = await createFixture(admin, ownerB.id);
    businessIds.push(fA.businessId, fB.businessId);

    const [b] = await createBooking(admin, fB, "2035-06-11T10:00:00-03:00", { email: "b@example.test" });
    bookingIdB = b.id;
    const [t] = await admin<{ id: string }[]>`
      insert into public.time_off (staff_id, period)
      values (${fB.staffId}, tstzrange('2035-06-12T10:00:00-03:00'::timestamptz, '2035-06-12T12:00:00-03:00'::timestamptz, '[)'))
      returning id`;
    timeOffIdB = t.id;
    const [j] = await admin<{ id: string }[]>`
      insert into public.jobs (type, idempotency_key) values ('send_confirmation', ${"rls-" + randomUUID()})
      returning id`;
    jobId = j.id;
  });

  afterAll(async () => {
    await deleteBusinesses(admin, businessIds);
    await deleteOwner(admin, ownerA.id);
    await deleteOwner(admin, ownerB.id);
    await admin`delete from public.jobs where id = ${jobId}`;
    await pool.end();
    await admin.end();
  });

  it("dono A enxerga o próprio negócio (controle positivo)", async () => {
    const rows = await comA((tx) => tx`select id from public.businesses where id = ${fA.businessId}`);
    expect(rows).toHaveLength(1);
  });

  it("dono A não lê nenhuma linha do negócio de B, em nenhuma tabela", async () => {
    const bId = fB.businessId;
    const bStaff = [fB.staffId, fB.staff2Id];

    for (const table of OWN_TABLES_WITH_BUSINESS_ID) {
      const col = table === "businesses" ? "id" : "business_id";
      const rows = await comA((tx) => tx.unsafe(`select * from public.${table} where ${col} = $1`, [bId]));
      expect(rows, table).toEqual([]);
    }

    const wh = await comA((tx) => tx`select id from public.working_hours where staff_id = any(${bStaff}::uuid[])`);
    expect(wh).toEqual([]);
    const to = await comA((tx) => tx`select id from public.time_off where id = ${timeOffIdB}::uuid`);
    expect(to).toEqual([]);
    const ss = await comA((tx) => tx`select staff_id from public.staff_services where staff_id = any(${bStaff}::uuid[])`);
    expect(ss).toEqual([]);
  });

  it("dono A não lê e-mail de profissional do negócio de B", async () => {
    const rows = await comA((tx) => tx`select email from public.staff where id = any(${[fB.staffId, fB.staff2Id]}::uuid[])`);
    expect(rows).toEqual([]);
  });

  it("dono A não altera nenhuma linha do negócio de B (UPDATE é filtrado pelo RLS)", async () => {
    const bId = fB.businessId;
    const updates: Array<[string, (tx: Tx) => PromiseLike<unknown>]> = [
      ["businesses", (tx) => tx`update public.businesses set name = 'HACKED' where id = ${bId}::uuid returning id`],
      ["perfil businesses", (tx) => tx`update public.businesses set bio = 'HACKED' where id = ${bId}::uuid returning id`],
      ["staff", (tx) => tx`update public.staff set name = 'HACKED' where business_id = ${bId}::uuid returning id`],
      ["services", (tx) => tx`update public.services set price_cents = 1 where business_id = ${bId}::uuid returning id`],
      ["bookings", (tx) => tx`update public.bookings set status = 'cancelled' where id = ${bookingIdB}::uuid returning id`],
      ["time_off", (tx) => tx`update public.time_off set period = null where id = ${timeOffIdB}::uuid returning id`],
      ["working_hours", (tx) => tx`update public.working_hours set weekday = 3 where staff_id = ${fB.staffId}::uuid returning id`],
    ];
    for (const [table, run] of updates) {
      // RLS não dá erro: simplesmente não encontra linhas para alterar
      const rows = await comA(run);
      expect(rows, table).toEqual([]);
    }

    // confirma no banco (como superusuário) que nada mudou
    const [biz] = await admin`select name from public.businesses where id = ${bId}`;
    expect(biz.name).not.toBe("HACKED");
    const [bk] = await admin`select status from public.bookings where id = ${bookingIdB}`;
    expect(bk.status).toBe("confirmed");
    const [svc] = await admin`select price_cents from public.services where business_id = ${bId} and name = 'Corte'`;
    expect(svc.price_cents).toBe(4000);
    const [wh] = await admin<{ n: number }[]>`select count(*)::int as n from public.working_hours where staff_id = ${fB.staffId} and weekday = 3`;
    expect(wh.n).toBe(1);
  });

  it("dono A não apaga nenhuma linha do negócio de B (DELETE é filtrado pelo RLS)", async () => {
    const bId = fB.businessId;
    const deletes: Array<[string, (tx: Tx) => PromiseLike<unknown>]> = [
      ["staff", (tx) => tx`delete from public.staff where business_id = ${bId}::uuid returning id`],
      ["services", (tx) => tx`delete from public.services where business_id = ${bId}::uuid returning id`],
      ["bookings", (tx) => tx`delete from public.bookings where id = ${bookingIdB}::uuid returning id`],
      ["time_off", (tx) => tx`delete from public.time_off where id = ${timeOffIdB}::uuid returning id`],
      ["working_hours", (tx) => tx`delete from public.working_hours where staff_id = ${fB.staffId}::uuid returning id`],
      ["staff_services", (tx) => tx`delete from public.staff_services where staff_id = ${fB.staffId}::uuid returning staff_id`],
      ["businesses", (tx) => tx`delete from public.businesses where id = ${bId}::uuid returning id`],
    ];
    for (const [table, run] of deletes) {
      const rows = await comA(run);
      expect(rows, table).toEqual([]);
    }

    const [{ n: bizCount }] = await admin<{ n: number }[]>`select count(*)::int as n from public.businesses where id = ${bId}`;
    const [{ n: staffCount }] = await admin<{ n: number }[]>`select count(*)::int as n from public.staff where business_id = ${bId}`;
    const [{ n: bkCount }] = await admin<{ n: number }[]>`select count(*)::int as n from public.bookings where id = ${bookingIdB}`;
    expect(bizCount).toBe(1);
    expect(staffCount).toBe(2);
    expect(bkCount).toBe(1);
  });

  it("dono A não insere dentro do negócio de B", async () => {
    const bId = fB.businessId;
    const attempts: Array<[string, (tx: Tx) => PromiseLike<unknown>]> = [
      ["staff", (tx) => tx`insert into public.staff (business_id, name) values (${bId}::uuid, 'Intruso')`],
      ["services", (tx) => tx`insert into public.services (business_id, name, duration_minutes) values (${bId}::uuid, 'X', 10)`],
      ["bookings", (tx) => tx`
        insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period)
        values (${bId}::uuid, ${fB.staffId}::uuid, ${fB.serviceId}::uuid, 'X', 'x@example.test', '1',
                '[2035-08-01 10:00+00,2035-08-01 10:30+00)')`],
      ["time_off", (tx) => tx`
        insert into public.time_off (staff_id, period)
        values (${fB.staffId}::uuid, '[2035-08-01 10:00+00,2035-08-01 11:00+00)')`],
      ["working_hours", (tx) => tx`
        insert into public.working_hours (staff_id, weekday, start_time, end_time)
        values (${fB.staffId}::uuid, 0, '09:00', '10:00')`],
    ];
    for (const [table, run] of attempts) {
      const err = await captureError(comA(run));
      expect(err?.code, table).toBe("42501");
    }
  });

  it("dono A não cria vínculo staff_services que cruza negócios", async () => {
    const err = await captureError(
      comA((tx) => tx`insert into public.staff_services (staff_id, service_id) values (${fA.staffId}::uuid, ${fB.serviceId}::uuid)`),
    );
    expect(err).not.toBeNull();
  });

  it("dono A consegue inserir e alterar no próprio negócio (controle positivo)", async () => {
    const [novo] = await comA((tx) => tx<{ id: string }[]>`
      insert into public.services (business_id, name, duration_minutes)
      values (${fA.businessId}::uuid, 'Hidratação', 40) returning id`);
    const up = await comA((tx) => tx`update public.services set price_cents = 9900 where id = ${novo.id}::uuid returning id`);
    expect(up).toHaveLength(1);
  });

  it("dono A não acessa jobs (nem leitura)", async () => {
    const err = await captureError(comA((tx) => tx`select id from public.jobs`));
    expect(err?.code).toBe("42501");
  });

  it("anon não lê bookings, time_off nem jobs", async () => {
    for (const table of ["bookings", "time_off", "jobs"]) {
      const err = await captureError(anon((tx) => tx.unsafe(`select * from public.${table}`)));
      expect(err?.code, table).toBe("42501");
    }
  });

  it("anon lê negócio, serviços e profissionais ativos, sem colunas sensíveis", async () => {
    const biz = await anon((tx) => tx`select id, name, slug, timezone from public.businesses where id = ${fB.businessId}::uuid`);
    expect(biz).toHaveLength(1);
    const svc = await anon((tx) => tx`select id, name from public.services where business_id = ${fB.businessId}::uuid`);
    expect(svc).toHaveLength(2);
    const staff = await anon((tx) => tx`select id, name from public.staff where business_id = ${fB.businessId}::uuid`);
    expect(staff).toHaveLength(2);
  });

  it("anon lê o perfil público, mas continua sem owner_id", async () => {
    await admin`update public.businesses set bio = 'Bio pública', whatsapp = '5511999998888', instagram = 'perfil', address = 'Rua Teste', accent_color = 'teal' where id = ${fB.businessId}::uuid`;
    const rows = await anon((tx) => tx`select bio, whatsapp, instagram, address, accent_color from public.businesses where id = ${fB.businessId}::uuid`);
    expect(rows[0]).toMatchObject({ bio: "Bio pública", whatsapp: "5511999998888", instagram: "perfil", address: "Rua Teste", accent_color: "teal" });
    const ownerErr = await captureError(anon((tx) => tx`select owner_id from public.businesses where id = ${fB.businessId}::uuid`));
    expect(ownerErr?.code).toBe("42501");
  });

  it("banco rejeita campos de perfil inválidos", async () => {
    const invalid: Array<() => PromiseLike<unknown>> = [
      () => admin`update public.businesses set bio = ${"x".repeat(161)} where id = ${fB.businessId}::uuid`,
      () => admin`update public.businesses set whatsapp = '11 (999)' where id = ${fB.businessId}::uuid`,
      () => admin`update public.businesses set instagram = '@perfil' where id = ${fB.businessId}::uuid`,
      () => admin`update public.businesses set address = ${"x".repeat(201)} where id = ${fB.businessId}::uuid`,
      () => admin`update public.businesses set accent_color = 'black' where id = ${fB.businessId}::uuid`,
    ];
    for (const attempt of invalid) expect(await captureError(attempt())).not.toBeNull();
  });

  it("anon não lê colunas sensíveis: owner_id do negócio e e-mail do profissional", async () => {
    const ownerErr = await captureError(anon((tx) => tx`select owner_id from public.businesses where id = ${fB.businessId}::uuid`));
    expect(ownerErr?.code).toBe("42501");

    const emailErr = await captureError(anon((tx) => tx`select email from public.staff where id = ${fB.staffId}::uuid`));
    expect(emailErr?.code).toBe("42501");

    const starErr = await captureError(anon((tx) => tx`select * from public.staff where id = ${fB.staffId}::uuid`));
    expect(starErr?.code).toBe("42501");
  });

  it("anon não lê profissionais ou serviços inativos", async () => {
    await admin`update public.staff set active = false where id = ${fB.staff2Id}`;
    await admin`update public.services set active = false where id = ${fB.service2Id}`;
    try {
      const staff = await anon((tx) => tx<{ id: string }[]>`select id from public.staff where business_id = ${fB.businessId}::uuid`);
      expect(staff.map((s) => s.id)).toEqual([fB.staffId]);
      const svc = await anon((tx) => tx<{ id: string }[]>`select id from public.services where business_id = ${fB.businessId}::uuid`);
      expect(svc.map((s) => s.id)).toEqual([fB.serviceId]);
    } finally {
      await admin`update public.staff set active = true where id = ${fB.staff2Id}`;
      await admin`update public.services set active = true where id = ${fB.service2Id}`;
    }
  });

  it("anon não consegue inserir reservas direto (só pela função create_booking)", async () => {
    const err = await captureError(anon((tx) => tx`
      insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period)
      values (${fB.businessId}::uuid, ${fB.staffId}::uuid, ${fB.serviceId}::uuid, 'X', 'x@example.test', '1',
              '[2035-09-01 10:00+00,2035-09-01 10:30+00)')`));
    expect(err?.code).toBe("42501");
  });

  it("anon não lê users nem sessions", async () => {
    const usersErr = await captureError(anon((tx) => tx`select id from public.users`));
    expect(usersErr?.code).toBe("42501");
    const sessionsErr = await captureError(anon((tx) => tx`select id_hash from public.sessions`));
    expect(sessionsErr?.code).toBe("42501");
  });

  it("dono não lê password_hash; lê só o próprio id e e-mail", async () => {
    const hashErr = await captureError(comA((tx) => tx`select password_hash from public.users`));
    expect(hashErr?.code).toBe("42501");

    const starErr = await captureError(comA((tx) => tx`select * from public.users`));
    expect(starErr?.code).toBe("42501");

    const proprio = await withOwner(ownerA.id, (tx) => tx<{ id: string; email: string }[]>`
      select id, email from public.users`, pool);
    expect(proprio.map((u) => u.id)).toEqual([ownerA.id]);
    expect(proprio[0].email).toBe(ownerA.email);
  });

  it("dono não lê sessions", async () => {
    const err = await captureError(comA((tx) => tx`select id_hash from public.sessions`));
    expect(err?.code).toBe("42501");
  });

  it("sem app.user_id definido o dono não vê nenhum negócio (falha fechada)", async () => {
    const rows = await withOwner(randomUUID(), (tx) => tx`select id from public.businesses where id = any(${businessIds}::uuid[])`, pool);
    expect(rows).toEqual([]);
  });

  it("agendei_app sem SET ROLE não lê nada (falha fechada)", async () => {
    const plain = pool;
    const tabela = await captureError(plain`select count(*) from public.businesses`);
    expect(tabela?.code).toBe("42501");

    const funcao = await captureError(plain`
      select * from public.get_busy_intervals(${fB.businessId}::uuid, now(), now() + interval '1 day')`);
    expect(funcao?.code).toBe("42501");

    const reserva = await captureError(plain`
      select * from public.create_booking(${fB.businessId}::uuid, ${fB.serviceId}::uuid, ${fB.staffId}::uuid,
        now() + interval '5 days', 'X', 'x@example.test', '1')`);
    expect(reserva?.code).toBe("42501");
  });
});
