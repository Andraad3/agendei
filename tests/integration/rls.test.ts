import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Fixture,
  type Owner,
  adminClient,
  anonClient,
  connect,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
  type Sql,
} from "./helpers";

// Dono A tenta acessar o negócio do dono B. Tudo deve voltar vazio (RLS filtra)
// ou falhar (INSERT fora do próprio negócio). Nada de B pode mudar.

const OWN_TABLES_WITH_BUSINESS_ID = ["businesses", "staff", "services", "bookings"] as const;

describe("RLS: isolamento entre donos", () => {
  let sql: Sql;
  let ownerA: Owner;
  let ownerB: Owner;
  let fA: Fixture;
  let fB: Fixture;
  let clientA: SupabaseClient;
  let bookingIdB: string;
  let timeOffIdB: string;
  let jobId: string;
  const businessIds: string[] = [];

  beforeAll(async () => {
    sql = connect(2);
    ownerA = await createOwner("rls-a");
    ownerB = await createOwner("rls-b");
    fA = await createFixture(sql, ownerA.id);
    fB = await createFixture(sql, ownerB.id);
    businessIds.push(fA.businessId, fB.businessId);

    const [b] = await createBooking(sql, fB, "2035-06-11T10:00:00-03:00", { email: "b@example.test" });
    bookingIdB = b.id;
    const [t] = await sql<{ id: string }[]>`
      insert into public.time_off (staff_id, period)
      values (${fB.staffId}, tstzrange('2035-06-12T10:00:00-03:00'::timestamptz, '2035-06-12T12:00:00-03:00'::timestamptz, '[)'))
      returning id`;
    timeOffIdB = t.id;
    const [j] = await sql<{ id: string }[]>`
      insert into public.jobs (type, idempotency_key) values ('send_confirmation', ${"rls-" + crypto.randomUUID()})
      returning id`;
    jobId = j.id;

    clientA = anonClient();
    const { error } = await clientA.auth.signInWithPassword({ email: ownerA.email, password: ownerA.password });
    if (error) throw new Error(`login do dono A falhou: ${error.message}`);
  });

  afterAll(async () => {
    await clientA.auth.signOut();
    await deleteBusinesses(sql, businessIds);
    await deleteOwner(ownerA.id);
    await deleteOwner(ownerB.id);
    await sql`delete from public.jobs where id = ${jobId}`;
    await sql.end();
  });

  it("dono A enxerga o próprio negócio (controle positivo)", async () => {
    const { data, error } = await clientA.from("businesses").select("id").eq("id", fA.businessId);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it("dono A não lê nenhuma linha do negócio de B, em nenhuma tabela", async () => {
    const bId = fB.businessId;
    const bStaff = [fB.staffId, fB.staff2Id];

    for (const table of OWN_TABLES_WITH_BUSINESS_ID) {
      const col = table === "businesses" ? "id" : "business_id";
      const { data, error } = await clientA.from(table).select("*").eq(col, bId);
      expect(error, table).toBeNull();
      expect(data, table).toEqual([]);
    }

    const { data: wh } = await clientA.from("working_hours").select("id").in("staff_id", bStaff);
    expect(wh).toEqual([]);
    const { data: to } = await clientA.from("time_off").select("id").eq("id", timeOffIdB);
    expect(to).toEqual([]);
    const { data: ss } = await clientA.from("staff_services").select("*").in("staff_id", bStaff);
    expect(ss).toEqual([]);
  });

  it("dono A não lê e-mail de profissional do negócio de B", async () => {
    const { data } = await clientA.from("staff").select("email").in("id", [fB.staffId, fB.staff2Id]);
    expect(data).toEqual([]);
  });

  it("dono A não altera nenhuma linha do negócio de B (UPDATE é filtrado pelo RLS)", async () => {
    const bId = fB.businessId;
    const attempts: Array<[string, () => PromiseLike<{ data: unknown[] | null; error: unknown }>]> = [
      ["businesses", () => clientA.from("businesses").update({ name: "HACKED" }).eq("id", bId).select()],
      ["staff", () => clientA.from("staff").update({ name: "HACKED" }).eq("business_id", bId).select()],
      ["services", () => clientA.from("services").update({ price_cents: 1 }).eq("business_id", bId).select()],
      ["bookings", () => clientA.from("bookings").update({ status: "cancelled" }).eq("id", bookingIdB).select()],
      ["time_off", () => clientA.from("time_off").update({ period: null }).eq("id", timeOffIdB).select()],
      ["working_hours", () => clientA.from("working_hours").update({ weekday: 3 }).in("staff_id", [fB.staffId]).select()],
    ];
    for (const [table, run] of attempts) {
      const { data, error } = await run();
      // RLS não dá erro: simplesmente não encontra linhas para alterar
      expect(error, table).toBeNull();
      expect(data, table).toEqual([]);
    }

    // confirma no banco (como postgres) que nada mudou
    const [biz] = await sql`select name from public.businesses where id = ${bId}`;
    expect(biz.name).not.toBe("HACKED");
    const [bk] = await sql`select status from public.bookings where id = ${bookingIdB}`;
    expect(bk.status).toBe("confirmed");
    const [svc] = await sql`select price_cents from public.services where business_id = ${bId} and name = 'Corte'`;
    expect(svc.price_cents).toBe(4000);
    const [wh] = await sql`select count(*)::int as n from public.working_hours where staff_id = ${fB.staffId} and weekday = 3`;
    expect(wh.n).toBe(1);
  });

  it("dono A não apaga nenhuma linha do negócio de B (DELETE é filtrado pelo RLS)", async () => {
    const bId = fB.businessId;
    const deletes: Array<[string, () => PromiseLike<{ data: unknown[] | null; error: unknown }>]> = [
      ["staff", () => clientA.from("staff").delete().eq("business_id", bId).select()],
      ["services", () => clientA.from("services").delete().eq("business_id", bId).select()],
      ["bookings", () => clientA.from("bookings").delete().eq("id", bookingIdB).select()],
      ["time_off", () => clientA.from("time_off").delete().eq("id", timeOffIdB).select()],
      ["working_hours", () => clientA.from("working_hours").delete().in("staff_id", [fB.staffId]).select()],
      ["staff_services", () => clientA.from("staff_services").delete().in("staff_id", [fB.staffId]).select()],
      ["businesses", () => clientA.from("businesses").delete().eq("id", bId).select()],
    ];
    for (const [table, run] of deletes) {
      const { data, error } = await run();
      expect(error, table).toBeNull();
      expect(data, table).toEqual([]);
    }

    const [{ n: bizCount }] = await sql`select count(*)::int as n from public.businesses where id = ${bId}`;
    const [{ n: staffCount }] = await sql`select count(*)::int as n from public.staff where business_id = ${bId}`;
    const [{ n: bkCount }] = await sql`select count(*)::int as n from public.bookings where id = ${bookingIdB}`;
    expect(bizCount).toBe(1);
    expect(staffCount).toBe(2);
    expect(bkCount).toBe(1);
  });

  it("dono A não insere dentro do negócio de B", async () => {
    const bId = fB.businessId;
    const attempts: Array<[string, () => PromiseLike<{ error: unknown }>]> = [
      ["staff", () => clientA.from("staff").insert({ business_id: bId, name: "Intruso" })],
      ["services", () => clientA.from("services").insert({ business_id: bId, name: "X", duration_minutes: 10 })],
      ["bookings", () => clientA.from("bookings").insert({
        business_id: bId, staff_id: fB.staffId, service_id: fB.serviceId,
        customer_name: "X", customer_email: "x@example.test", customer_phone: "1",
        period: "[2035-08-01 10:00+00,2035-08-01 10:30+00)",
      })],
      ["time_off", () => clientA.from("time_off").insert({
        staff_id: fB.staffId, period: "[2035-08-01 10:00+00,2035-08-01 11:00+00)",
      })],
      ["working_hours", () => clientA.from("working_hours").insert({
        staff_id: fB.staffId, weekday: 0, start_time: "09:00", end_time: "10:00",
      })],
    ];
    for (const [table, run] of attempts) {
      const { error } = await run();
      expect(error, table).not.toBeNull();
    }
  });

  it("dono A não cria vínculo staff_services que cruza negócios", async () => {
    const { error } = await clientA
      .from("staff_services")
      .insert({ staff_id: fA.staffId, service_id: fB.serviceId });
    expect(error).not.toBeNull();
  });

  it("dono A consegue inserir e alterar no próprio negócio (controle positivo)", async () => {
    const { data, error } = await clientA
      .from("services")
      .insert({ business_id: fA.businessId, name: "Hidratação", duration_minutes: 40 })
      .select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    const { error: upErr, data: upData } = await clientA
      .from("services").update({ price_cents: 9900 }).eq("id", data![0].id).select();
    expect(upErr).toBeNull();
    expect(upData).toHaveLength(1);
  });

  it("dono A não acessa jobs (nem leitura)", async () => {
    const { data, error } = await clientA.from("jobs").select("id");
    expect(error).not.toBeNull();
    expect(data ?? []).toEqual([]);
  });

  it("anon não lê bookings, time_off nem jobs", async () => {
    const anon = anonClient();
    for (const table of ["bookings", "time_off", "jobs"] as const) {
      const { data, error } = await anon.from(table).select("*");
      expect(error, table).not.toBeNull();
      expect(data ?? [], table).toEqual([]);
    }
  });

  it("anon lê negócio, serviços e profissionais ativos, sem colunas sensíveis", async () => {
    const anon = anonClient();

    const { data: biz, error: bizErr } = await anon
      .from("businesses").select("id, name, slug, timezone").eq("id", fB.businessId);
    expect(bizErr).toBeNull();
    expect(biz).toHaveLength(1);

    const { data: svc } = await anon.from("services").select("id, name").eq("business_id", fB.businessId);
    expect(svc?.length).toBe(2);

    const { data: staff } = await anon.from("staff").select("id, name").eq("business_id", fB.businessId);
    expect(staff?.length).toBe(2);
  });

  it("anon não lê colunas sensíveis: owner_id do negócio e e-mail do profissional", async () => {
    const anon = anonClient();

    const { error: ownerErr } = await anon.from("businesses").select("owner_id").eq("id", fB.businessId);
    expect(ownerErr).not.toBeNull();

    const { error: emailErr } = await anon.from("staff").select("email").eq("id", fB.staffId);
    expect(emailErr).not.toBeNull();

    const { data: star } = await anon.from("staff").select("*").eq("id", fB.staffId);
    expect(star ?? []).toEqual([]);
  });

  it("anon não lê profissionais ou serviços inativos", async () => {
    await sql`update public.staff set active = false where id = ${fB.staff2Id}`;
    await sql`update public.services set active = false where id = ${fB.service2Id}`;
    try {
      const anon = anonClient();
      const { data: staff } = await anon.from("staff").select("id").eq("business_id", fB.businessId);
      expect(staff?.map((s) => s.id)).toEqual([fB.staffId]);
      const { data: svc } = await anon.from("services").select("id").eq("business_id", fB.businessId);
      expect(svc?.map((s) => s.id)).toEqual([fB.serviceId]);
    } finally {
      await sql`update public.staff set active = true where id = ${fB.staff2Id}`;
      await sql`update public.services set active = true where id = ${fB.service2Id}`;
    }
  });

  it("anon não consegue inserir reservas direto (só pela RPC)", async () => {
    const anon = anonClient();
    const { error } = await anon.from("bookings").insert({
      business_id: fB.businessId, staff_id: fB.staffId, service_id: fB.serviceId,
      customer_name: "X", customer_email: "x@example.test", customer_phone: "1",
      period: "[2035-09-01 10:00+00,2035-09-01 10:30+00)",
    });
    expect(error).not.toBeNull();
  });

  it("service role (admin) enxerga jobs", async () => {
    const { data, error } = await adminClient().from("jobs").select("id").eq("id", jobId);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });
});
