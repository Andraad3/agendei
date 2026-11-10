import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { computeAvailability, type Slot } from "@/lib/availability";
import { getAvailability } from "@/lib/db/availability";
import {
  type Fixture,
  type Owner,
  anonClient,
  captureError,
  connect,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
  type Sql,
  TZ,
} from "./helpers";

// Dia fixo bem no futuro (antecedência não atrapalha). Offset -03:00 = America/Sao_Paulo.
const day = "2035-06-11";
const at = (hhmm: string) => `${day}T${hhmm}:00-03:00`;

const ROLLBACK = new Error("rollback");

describe("get_busy_intervals + disponibilidade (integração)", () => {
  let sql: Sql;
  let owner: Owner;
  const businessIds: string[] = [];
  let f: Fixture;

  beforeAll(async () => {
    sql = connect(2);
    owner = await createOwner("availability");
    f = await createFixture(sql, owner.id); // buffer 10 min, antecedência 60 min, 09–18 todo dia
    businessIds.push(f.businessId);
    // Zé: Corte 10:00–10:30 (com buffer 10, bloqueia 09:30–10:40 para novos inícios de Corte).
    await createBooking(sql, { ...f, staffId: f.staffId }, at("10:00"), {
      name: "Cliente Sigiloso",
      email: "sigiloso@example.test",
      phone: "+5511988887777",
    });
  });

  afterAll(async () => {
    await deleteBusinesses(sql, businessIds);
    await deleteOwner(owner.id);
    await sql.end();
  });

  const fromTo = {
    p_business_id: "", // preenchido em cada teste
    p_from: `${day}T00:00:00-03:00`,
    p_to: `${day}T23:59:59-03:00`,
  };

  it("anon chama get_busy_intervals e recebe a reserva de Zé, sem dados de cliente", async () => {
    const { data, error } = await anonClient().rpc("get_busy_intervals", {
      ...fromTo,
      p_business_id: f.businessId,
    });
    expect(error).toBeNull();
    const rows = data as Array<Record<string, unknown>>;
    const booking = rows.find((r) => r.kind === "booking");
    expect(booking).toBeDefined();
    expect(booking?.staff_id).toBe(f.staffId);
    expect(new Date(booking?.starts_at as string).toISOString()).toBe(new Date(at("10:00")).toISOString());
    expect(new Date(booking?.ends_at as string).toISOString()).toBe(new Date(at("10:30")).toISOString());

    // Só colunas de agenda: nada de nome, e-mail ou telefone do cliente.
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(["ends_at", "kind", "staff_id", "starts_at"]);
    }
    expect(JSON.stringify(rows)).not.toContain("Cliente Sigiloso");
    expect(JSON.stringify(rows)).not.toContain("sigiloso@example.test");
  });

  it("recusa faixas maiores que 8 dias", async () => {
    const { error } = await anonClient().rpc("get_busy_intervals", {
      p_business_id: f.businessId,
      p_from: `${day}T00:00:00-03:00`,
      p_to: `2035-06-20T00:00:00-03:00`,
    });
    expect(error?.message).toContain("intervalo inválido");
  });

  it("getAvailability (anon) não oferece o horário reservado nem o buffer dele", async () => {
    const slots = await getAvailability({
      businessId: f.businessId,
      serviceId: f.serviceId,
      staffId: f.staffId,
      date: day,
    });
    expect(slots.length).toBeGreaterThan(0);

    const s = slots.map((x) => x.start);
    expect(s).not.toContain(new Date(at("10:00")).toISOString());
    // Início 09:45 termina 10:15, dentro do buffer; 10:45 é o primeiro livre depois.
    expect(s).not.toContain(new Date(at("09:45")).toISOString());
    expect(s).toContain(new Date(at("09:15")).toISOString());
    expect(s).toContain(new Date(at("10:45")).toISOString());
  });

  it("'qualquer profissional' lista quem está livre; Carlos aparece onde Zé não está", async () => {
    const slots = await getAvailability({
      businessId: f.businessId,
      serviceId: f.serviceId,
      staffId: "any",
      date: day,
    });
    const at1000 = slots.find((x) => x.start === new Date(at("10:00")).toISOString());
    expect(at1000?.staffIds).toEqual([f.staff2Id]);
  });

  it("staffId fora de quem faz o serviço retorna []", async () => {
    // Carlos não faz a Barba.
    const slots = await getAvailability({
      businessId: f.businessId,
      serviceId: f.service2Id,
      staffId: f.staff2Id,
      date: day,
    });
    expect(slots).toEqual([]);
  });

  it("todo slot calculado é aceito por create_booking (e o 10:00 de Zé é recusado)", async () => {
    const busyRows = await fetchBusy(f.businessId);
    const slots = await getAvailability({
      businessId: f.businessId,
      serviceId: f.serviceId,
      staffId: "any",
      date: day,
    });
    expect(slots.length).toBeGreaterThan(10);

    // Cada candidato roda numa transação que é desfeita: uma reserva não bloqueia as outras.
    for (const slot of slots) {
      for (const staffId of slot.staffIds) {
        expect(await rpcAccepts(sql, { ...f, staffId }, slot.start)).toBe(true);
      }
    }

    // O horário reservado não está entre os slots, e a RPC o recusa para Zé.
    expect(slots.find((x) => x.start === new Date(at("10:00")).toISOString() && x.staffIds.includes(f.staffId))).toBeUndefined();
    expect(await rpcAccepts(sql, { ...f, staffId: f.staffId }, new Date(at("10:00")).toISOString())).toBe(false);

    expect(busyRows.length).toBeGreaterThan(0);
  });

  it("computeAvailability direto com os mesmos dados dá o mesmo resultado que getAvailability", async () => {
    const [biz] = await sql<{ buffer_minutes: number; min_notice_minutes: number }[]>`
      select buffer_minutes, min_notice_minutes from public.businesses where id = ${f.businessId}`;
    const hours = await sql<{ staff_id: string; weekday: number; start_time: string; end_time: string }[]>`
      select staff_id, weekday, start_time, end_time from public.working_hours
      where staff_id = ${f.staffId}`;
    const busyRows = await fetchBusy(f.businessId);

    const fromDb = await getAvailability({
      businessId: f.businessId,
      serviceId: f.serviceId,
      staffId: f.staffId,
      date: day,
    });
    const direct: Slot[] = computeAvailability({
      date: day,
      timezone: TZ,
      durationMinutes: 30,
      bufferMinutes: biz.buffer_minutes,
      minNoticeMinutes: biz.min_notice_minutes,
      now: new Date(),
      staffIds: [f.staffId],
      workingHours: hours.map((h) => ({
        staffId: h.staff_id,
        weekday: h.weekday,
        start: h.start_time,
        end: h.end_time,
      })),
      busy: busyRows,
    });
    expect(direct.map((s) => s.start)).toEqual(fromDb.map((s) => s.start));
  });
});

type BusyRow = { staffId: string; start: Date; end: Date; kind: "booking" | "time_off" };

async function fetchBusy(businessId: string): Promise<BusyRow[]> {
  const { data, error } = await anonClient().rpc("get_busy_intervals", {
    p_business_id: businessId,
    p_from: `${day}T00:00:00-03:00`,
    p_to: `${day}T23:59:59-03:00`,
  });
  if (error) throw error;
  return (data as Array<{ staff_id: string; starts_at: string; ends_at: string; kind: string }>).map((r) => ({
    staffId: r.staff_id,
    start: new Date(r.starts_at),
    end: new Date(r.ends_at),
    kind: r.kind === "booking" ? "booking" : "time_off",
  }));
}

/** A RPC aceitaria a reserva neste horário? Roda numa transação desfeita. */
async function rpcAccepts(
  sql: Sql,
  f: { businessId: string; serviceId: string; staffId: string },
  start: string,
): Promise<boolean> {
  let ok = false;
  await sql
    .begin(async (tx) => {
      ok = (await captureError(createBooking(tx as unknown as Sql, f, start))) === null;
      throw ROLLBACK;
    })
    .catch((err: unknown) => {
      if (err !== ROLLBACK) throw err;
    });
  return ok;
}
