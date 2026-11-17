import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withOwner } from "@/lib/db/client";
import { negocioDoDono, reservaPorId, reservasDaAgendaNoPeriodo } from "@/lib/realtime/agenda-queries";
import {
  type Fixture,
  type Owner,
  type Sql,
  connectAdmin,
  connectApp,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
} from "./helpers";

// Leituras da agenda sob withOwner: o dono enxerga só o próprio negócio (RLS), e o status da reserva
// vem junto para a ressincronização de uma reserva só.

const DIA = { from: "2035-10-20T00:00:00-03:00", to: "2035-10-21T00:00:00-03:00" };
const range = (r: { from: string; to: string }) => ({
  from: new Date(r.from).toISOString(),
  to: new Date(r.to).toISOString(),
});

describe("agenda: leituras sob withOwner", () => {
  let admin: Sql;
  let pool: Sql;
  let ownerA: Owner;
  let ownerB: Owner;
  let fa: Fixture;
  let fb: Fixture;

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(2);
    ownerA = await createOwner(admin, "agenda-a");
    ownerB = await createOwner(admin, "agenda-b");
    fa = await createFixture(admin, ownerA.id);
    fb = await createFixture(admin, ownerB.id);
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [fa.businessId, fb.businessId]);
    await deleteOwner(admin, ownerA.id);
    await deleteOwner(admin, ownerB.id);
    await pool.end();
    await admin.end();
  });

  it("negocioDoDono devolve o negócio da sessão, e cada dono vê o seu", async () => {
    expect(await withOwner(ownerA.id, negocioDoDono, pool)).toBe(fa.businessId);
    expect(await withOwner(ownerB.id, negocioDoDono, pool)).toBe(fb.businessId);
  });

  it("lista as reservas visíveis (confirmadas, concluídas e faltas) que sobrepõem o intervalo, sem as canceladas", async () => {
    const [dentro] = await createBooking(admin, fa, "2035-10-20T10:00:00-03:00", { name: "Ana Dentro" });
    const [cancelada] = await createBooking(admin, fa, "2035-10-20T12:00:00-03:00", { name: "Bia Cancelada" });
    await admin`update public.bookings set status = 'cancelled' where id = ${cancelada.id}::uuid`;
    const [faltou] = await createBooking(admin, fa, "2035-10-20T14:00:00-03:00", { name: "Dani Faltou" });
    await admin`update public.bookings set status = 'no_show' where id = ${faltou.id}::uuid`;
    const [concluiu] = await createBooking(admin, fa, "2035-10-20T15:00:00-03:00", { name: "Eva Concluiu" });
    await admin`update public.bookings set status = 'completed' where id = ${concluiu.id}::uuid`;
    await createBooking(admin, fa, "2035-10-22T10:00:00-03:00", { name: "Caio Fora" });

    const lista = await withOwner(ownerA.id, (tx) => reservasDaAgendaNoPeriodo(tx, fa.businessId, range(DIA)), pool);
    const ids = lista.map((b) => b.id);
    expect(ids).toContain(dentro.id);
    expect(ids).not.toContain(cancelada.id);
    expect(lista.find((b) => b.id === faltou.id)?.status).toBe("no_show");
    expect(lista.find((b) => b.id === concluiu.id)?.status).toBe("completed");
    expect(lista.find((b) => b.id === dentro.id)).toEqual({
      id: dentro.id,
      start: "2035-10-20T13:00:00.000Z",
      end: "2035-10-20T13:30:00.000Z",
      customerName: "Ana Dentro",
      customerPhone: "+5511999999999",
      serviceName: "Corte",
      staffName: "Zé",
      staffId: fa.staffId,
      status: "confirmed",
    });
    expect(lista.map((b) => b.customerName)).not.toContain("Caio Fora");
  });

  it("RLS: o dono B não lê a agenda do negócio A, mesmo passando o id dele", async () => {
    const lista = await withOwner(
      ownerB.id,
      (tx) => reservasDaAgendaNoPeriodo(tx, fa.businessId, range(DIA)),
      pool,
    );
    expect(lista).toEqual([]);
  });

  it("reservaPorId devolve o status, inclusive cancelada; para outro dono devolve null", async () => {
    const [reserva] = await createBooking(admin, fa, "2035-10-20T15:00:00-03:00", { name: "Dani" });
    await admin`update public.bookings set status = 'cancelled' where id = ${reserva.id}::uuid`;

    const doDono = await withOwner(ownerA.id, (tx) => reservaPorId(tx, fa.businessId, reserva.id), pool);
    expect(doDono?.status).toBe("cancelled");
    expect(doDono?.customerName).toBe("Dani");
    expect(doDono?.staffId).toBe(fa.staffId);

    const deOutro = await withOwner(ownerB.id, (tx) => reservaPorId(tx, fa.businessId, reserva.id), pool);
    expect(deOutro).toBeNull();
  });
});
