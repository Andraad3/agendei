import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Fixture,
  type Owner,
  captureError,
  connect,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
  type Sql,
} from "./helpers";

// Data fixa bem no futuro: a antecedência mínima não atrapalha e o fuso é explícito.
// Offset -03:00 = America/Sao_Paulo (sem horário de verão desde 2019).
const day = "2035-06-11";
const at = (hhmm: string) => `${day}T${hhmm}:00-03:00`;

describe("create_booking: validações", () => {
  let sql: Sql;
  let owner: Owner;
  const businessIds: string[] = [];
  let f: Fixture;
  // Um dono tem um só negócio: cada negócio extra do teste ganha um dono próprio.
  const extraOwners: string[] = [];
  async function newFixture() {
    const extra = await createOwner("booking-extra");
    extraOwners.push(extra.id);
    return createFixture(sql, extra.id);
  }

  beforeAll(async () => {
    sql = connect(2);
    owner = await createOwner("booking");
    f = await newFixture(); //KEEP
    businessIds.push(f.businessId);
  });

  afterAll(async () => {
    await deleteBusinesses(sql, businessIds);
    await deleteOwner(owner.id);
    for (const id of extraOwners) await deleteOwner(id);
    await sql.end();
  });

  it("cria a reserva com o período exato do serviço, status confirmed", async () => {
    const [b] = await createBooking(sql, { ...f, serviceId: f.serviceId, staffId: f.staffId }, at("10:00"));
    expect(b.status).toBe("confirmed");
    expect(b.business_id).toBe(f.businessId);
    // postgres.js devolve tstzrange como texto: medimos os limites no próprio SQL
    const [{ start, end }] = await sql<{ start: Date; end: Date }[]>`
      select lower(period) as start, upper(period) as end from public.bookings where id = ${b.id}`;
    expect(start.toISOString()).toBe(new Date(at("10:00")).toISOString());
    expect(end.toISOString()).toBe(new Date(at("10:30")).toISOString());
  });

  it("converte o fuso do negócio: 09:00 em São Paulo passa, 06:00 local (09:00 UTC) não", async () => {
    // 09:00 local = 12:00 UTC: dentro de 09–18.
    await expect(
      createBooking(sql, { ...f, staffId: f.staff2Id }, at("09:00")),
    ).resolves.toHaveLength(1);

    // 06:00 local = 09:00 UTC: em UTC parece dentro do expediente, mas em SP está fora.
    const err = await captureError(createBooking(sql, { ...f, staffId: f.staff2Id }, at("06:00")));
    expect(err?.hint).toBe("outside_working_hours");
  });

  it("recusa atendimento fora do horário de funcionamento", async () => {
    // 17:50 + 30 min termina 18:20, depois do fim do expediente (18:00)
    const err = await captureError(createBooking(sql, { ...f, staffId: f.staff2Id }, at("17:50")));
    expect(err?.hint).toBe("outside_working_hours");
  });

  it("recusa antecedência menor que o mínimo (e horários no passado)", async () => {
    const inTenMinutes = new Date(Date.now() + 10 * 60_000).toISOString();
    const err1 = await captureError(createBooking(sql, { ...f, staffId: f.staff2Id }, inTenMinutes));
    expect(err1?.hint).toBe("min_notice");

    const past = new Date(Date.now() - 60 * 60_000).toISOString();
    const err2 = await captureError(createBooking(sql, { ...f, staffId: f.staff2Id }, past));
    expect(err2?.hint).toBe("min_notice");
  });

  it("recusa profissional que não faz o serviço", async () => {
    // Carlos não faz a Barba (service2)
    const err = await captureError(
      createBooking(sql, { businessId: f.businessId, serviceId: f.service2Id, staffId: f.staff2Id }, at("11:00")),
    );
    expect(err?.hint).toBe("staff_service_mismatch");
  });

  it("recusa serviço ou profissional de outro negócio e serviço inativo", async () => {
    const other = await newFixture();
    businessIds.push(other.businessId);

    const wrongBiz = await captureError(
      createBooking(sql, { businessId: f.businessId, serviceId: other.serviceId, staffId: f.staffId }, at("12:00")),
    );
    expect(wrongBiz?.hint).toBe("invalid_service");

    const wrongStaff = await captureError(
      createBooking(sql, { businessId: f.businessId, serviceId: f.serviceId, staffId: other.staffId }, at("12:00")),
    );
    expect(wrongStaff?.hint).toBe("invalid_staff");

    await sql`update public.services set active = false where id = ${f.service2Id}`;
    const inactive = await captureError(
      createBooking(sql, { ...f, serviceId: f.service2Id, staffId: f.staffId }, at("12:00")),
    );
    expect(inactive?.hint).toBe("invalid_service");
    await sql`update public.services set active = true where id = ${f.service2Id}`;
  });

  it("recusa horário com bloqueio (time_off) do profissional", async () => {
    const t = await newFixture();
    businessIds.push(t.businessId);
    await sql`
      insert into public.time_off (staff_id, period)
      values (${t.staffId}, tstzrange(${at("13:00")}::timestamptz, ${at("14:00")}::timestamptz, '[)'))`;

    const err = await captureError(createBooking(sql, t, at("13:15")));
    expect(err?.hint).toBe("time_off");

    // logo depois do bloqueio, livre
    await expect(createBooking(sql, t, at("14:00"))).resolves.toHaveLength(1);
  });

  it("recusa sobreposição e respeita o buffer entre atendimentos", async () => {
    const b = await newFixture();
    businessIds.push(b.businessId);
    // reserva existente 12:00–12:30 (buffer do negócio: 10 min)
    await createBooking(sql, b, at("12:00"));

    // sobreposição direta
    const overlap = await captureError(createBooking(sql, b, at("12:10")));
    expect(overlap?.hint).toBe("slot_taken");

    // 12:35 começa só 5 min depois: dentro do buffer
    const withinBuffer = await captureError(createBooking(sql, b, at("12:35")));
    expect(withinBuffer?.hint).toBe("slot_taken");

    // 12:40 começa 10 min depois: exatamente o buffer, permitido
    await expect(createBooking(sql, b, at("12:40"))).resolves.toHaveLength(1);
  });

  it("normaliza o e-mail e recusa dados de cliente inválidos", async () => {
    const [row] = await createBooking(sql, f, at("15:00"), { email: "  Ana@Example.COM " });
    expect(row.customer_email).toBe("ana@example.com");

    const err = await captureError(createBooking(sql, f, at("16:00"), { email: "sem-arroba" }));
    expect(err?.hint).toBe("invalid_customer");
  });

  it("a constraint bookings_no_overlap impede overlap mesmo sem a RPC", async () => {
    const c = await newFixture();
    businessIds.push(c.businessId);
    await createBooking(sql, c, at("10:00"));

    const err = await captureError(sql`
      insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period)
      values (${c.businessId}, ${c.staffId}, ${c.serviceId}, 'X', 'x@example.test', '1',
              tstzrange(${at("10:10")}::timestamptz, ${at("10:40")}::timestamptz, '[)'))`);
    expect(err?.code).toBe("23P01");

    // cancelada não conta para a constraint (status = 'confirmed' só)
    await sql`update public.bookings set status = 'cancelled' where staff_id = ${c.staffId}`;
    await expect(createBooking(sql, c, at("10:10"))).resolves.toHaveLength(1);
  });
});
