import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type BusyInterval, computeAvailability, type Slot } from "@/lib/availability";
import {
  type Fixture,
  type Owner,
  type Sql,
  TZ,
  captureError,
  connectAdmin,
  connectApp,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
  withAnon,
} from "./helpers";

// Dia fixo bem no futuro (antecedência não atrapalha). Offset -03:00 = America/Sao_Paulo.
const day = "2035-06-11";
const at = (hhmm: string) => `${day}T${hhmm}:00-03:00`;

describe("get_busy_intervals + disponibilidade (banco)", () => {
  let admin: Sql;
  let pool: Sql;
  let owner: Owner;
  const businessIds: string[] = [];
  let f: Fixture;

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(2);
    owner = await createOwner(admin, "availability");
    f = await createFixture(admin, owner.id); // buffer 10 min, antecedência 60 min, 09–18 todo dia
    businessIds.push(f.businessId);
    // Zé: Corte 10:00–10:30 (com buffer 10, bloqueia 09:30–10:40 para novos inícios de Corte).
    await createBooking(admin, { ...f, staffId: f.staffId }, at("10:00"), {
      name: "Cliente Sigiloso",
      email: "sigiloso@example.test",
      phone: "+5511988887777",
    });
  });

  afterAll(async () => {
    await deleteBusinesses(admin, businessIds);
    await deleteOwner(admin, owner.id);
    await pool.end();
    await admin.end();
  });

  /** Ocupação do dia, pela função que a página pública usa (papel agendei_anon). */
  async function busyDoDia(businessId: string): Promise<BusyInterval[]> {
    const rows = await withAnon(
      (tx) => tx<{ staff_id: string; starts_at: Date; ends_at: Date; kind: string }[]>`
        select staff_id, starts_at, ends_at, kind
        from public.get_busy_intervals(${businessId}::uuid, ${at("00:00")}::timestamptz, ${`${day}T23:59:59-03:00`}::timestamptz)`,
      pool,
    );
    return rows.map((r) => ({ staffId: r.staff_id, start: r.starts_at, end: r.ends_at, kind: r.kind as "booking" | "time_off" }));
  }

  it("anon recebe a reserva de Zé, sem dados de cliente", async () => {
    const rows = await withAnon(
      (tx) => tx<Record<string, unknown>[]>`
        select * from public.get_busy_intervals(${f.businessId}::uuid, ${at("00:00")}::timestamptz, ${`${day}T23:59:59-03:00`}::timestamptz)`,
      pool,
    );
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
    const err = await captureError(
      withAnon(
        (tx) => tx`select * from public.get_busy_intervals(${f.businessId}::uuid, ${at("00:00")}::timestamptz, '2035-06-20T00:00:00-03:00'::timestamptz)`,
        pool,
      ),
    );
    expect(err?.hint).toBe("invalid_range");
  });

  it("disponibilidade (função pura) não oferece o horário reservado nem o buffer dele", async () => {
    const slots = await disponibilidade(f.staffId, f.businessId);
    const s = slots.map((x) => x.start);
    expect(slots.length).toBeGreaterThan(0);
    expect(s).not.toContain(new Date(at("10:00")).toISOString());
    // Início 09:45 termina 10:15, dentro do buffer; 10:45 é o primeiro livre depois.
    expect(s).not.toContain(new Date(at("09:45")).toISOString());
    expect(s).toContain(new Date(at("09:15")).toISOString());
    expect(s).toContain(new Date(at("10:45")).toISOString());
  });

  it("todo slot calculado é aceito por create_booking (e o 10:00 de Zé é recusado)", async () => {
    const slots = await disponibilidade(null, f.businessId);
    expect(slots.length).toBeGreaterThan(10);

    // Cada candidato roda numa transação que é desfeita: uma reserva não bloqueia as outras.
    for (const slot of slots) {
      for (const staffId of slot.staffIds) {
        expect(await rpcAccepts({ ...f, staffId }, slot.start), `${staffId} ${slot.start}`).toBe(true);
      }
    }

    expect(slots.find((x) => x.start === new Date(at("10:00")).toISOString() && x.staffIds.includes(f.staffId))).toBeUndefined();
    expect(await rpcAccepts({ ...f, staffId: f.staffId }, new Date(at("10:00")).toISOString())).toBe(false);
  });

  it("'qualquer profissional' lista quem está livre; Carlos aparece onde Zé não está", async () => {
    const slots = await disponibilidade(null, f.businessId);
    const at1000 = slots.find((x) => x.start === new Date(at("10:00")).toISOString());
    expect(at1000?.staffIds).toEqual([f.staff2Id]);
  });

  /** Disponibilidade calculada com as regras de expediente do banco e a ocupação do anon. */
  async function disponibilidade(staffId: string | null, businessId: string): Promise<Slot[]> {
    const [biz] = await admin<{ buffer_minutes: number; min_notice_minutes: number }[]>`
      select buffer_minutes, min_notice_minutes from public.businesses where id = ${businessId}`;
    const hours = await admin<{ staff_id: string; weekday: number; start_time: string; end_time: string }[]>`
      select staff_id, weekday, start_time, end_time from public.working_hours
      where staff_id = any(${[f.staffId, f.staff2Id]}::uuid[])`;
    return computeAvailability({
      date: day,
      timezone: TZ,
      durationMinutes: 30,
      bufferMinutes: biz.buffer_minutes,
      minNoticeMinutes: biz.min_notice_minutes,
      now: new Date(),
      staffIds: staffId ? [staffId] : [f.staffId, f.staff2Id],
      workingHours: hours.map((h) => ({ staffId: h.staff_id, weekday: h.weekday, start: h.start_time, end: h.end_time })),
      busy: await busyDoDia(businessId),
    });
  }

  /** A função aceitaria a reserva neste horário? Roda numa transação desfeita. */
  async function rpcAccepts(
    fx: { businessId: string; serviceId: string; staffId: string },
    start: string,
  ): Promise<boolean> {
    let ok = false;
    await admin
      .begin(async (tx) => {
        ok = (await captureError(createBooking(tx as unknown as Sql, fx, start))) === null;
        throw new RollbackSentinel();
      })
      .catch((err: unknown) => {
        if (!(err instanceof RollbackSentinel)) throw err;
      });
    return ok;
  }
});

class RollbackSentinel extends Error {}
