import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBookingHub, parseBookingNotify, type BookingHub, type HubEvent } from "@/lib/realtime/booking-hub";
import { createSql } from "@/lib/db/client";
import {
  type Fixture,
  type Owner,
  type Sql,
  connectAdmin,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
} from "./helpers";

// Hub de LISTEN: uma conexão dedicada, eventos por negócio, entrega só para o assinante do negócio.

type Recebido = { op: string; id: string };

/** Espera um evento que bata com o predicado, ou falha por timeout. */
function esperar(lista: Recebido[], pred: (e: Recebido) => boolean, ms = 5_000): Promise<Recebido> {
  return new Promise((resolve, reject) => {
    const inicio = Date.now();
    const timer = setInterval(() => {
      const achado = lista.find(pred);
      if (achado) {
        clearInterval(timer);
        resolve(achado);
      } else if (Date.now() - inicio > ms) {
        clearInterval(timer);
        reject(new Error("evento não chegou a tempo"));
      }
    }, 20);
  });
}

/** Coletor de eventos de booking de um assinante (ignora `resync`). */
function coletor() {
  const eventos: Recebido[] = [];
  const cb = (event: HubEvent) => {
    if (event.kind === "booking") eventos.push({ op: event.op, id: event.id });
  };
  return { eventos, cb };
}

describe("parseBookingNotify", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const NEG = "22222222-2222-4222-8222-222222222222";

  it("aceita o payload do trigger", () => {
    expect(parseBookingNotify(JSON.stringify({ op: "INSERT", id: ID, business_id: NEG }))).toEqual({
      op: "INSERT",
      id: ID,
      businessId: NEG,
    });
  });

  it("ignora payload malformado: JSON inválido, op desconhecido, ids que não são uuid, campos faltando", () => {
    expect(parseBookingNotify("nao-e-json")).toBeNull();
    expect(parseBookingNotify("null")).toBeNull();
    expect(parseBookingNotify(JSON.stringify({ op: "TRUNCATE", id: ID, business_id: NEG }))).toBeNull();
    expect(parseBookingNotify(JSON.stringify({ op: "INSERT", id: "x", business_id: NEG }))).toBeNull();
    expect(parseBookingNotify(JSON.stringify({ op: "INSERT", id: ID }))).toBeNull();
  });
});

describe("booking hub: LISTEN booking_changes", () => {
  let admin: Sql;
  let hubSql: Sql;
  let hub: BookingHub;
  let ownerA: Owner;
  let ownerB: Owner;
  let fa: Fixture;
  let fb: Fixture;

  beforeAll(async () => {
    admin = connectAdmin(2);
    ownerA = await createOwner(admin, "hub-a");
    ownerB = await createOwner(admin, "hub-b");
    fa = await createFixture(admin, ownerA.id);
    fb = await createFixture(admin, ownerB.id);
    // Conexão própria do hub (o singleton do app faz o mesmo com max 1).
    hubSql = createSql({ max: 1 });
    hub = createBookingHub(hubSql);
    await hub.ready();
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [fa.businessId, fb.businessId]);
    await deleteOwner(admin, ownerA.id);
    await deleteOwner(admin, ownerB.id);
    await hubSql.end();
    await admin.end();
  });

  it("assinante do negócio A recebe insert, update e delete de A, e nada de B", async () => {
    const a = coletor();
    const b = coletor();
    const unsubA = hub.subscribe(fa.businessId, a.cb);
    const unsubB = hub.subscribe(fb.businessId, b.cb);

    const [reservaA] = await createBooking(admin, fa, "2035-10-10T10:00:00-03:00");
    await admin`update public.bookings set status = 'cancelled' where id = ${reservaA.id}::uuid`;
    await admin`delete from public.bookings where id = ${reservaA.id}::uuid`;

    const [reservaB] = await createBooking(admin, fb, "2035-10-10T10:00:00-03:00");
    await esperar(a.eventos, (e) => e.id === reservaA.id && e.op === "DELETE");
    await esperar(b.eventos, (e) => e.id === reservaB.id && e.op === "INSERT");

    expect(a.eventos.filter((e) => e.id === reservaA.id).map((e) => e.op)).toEqual(["INSERT", "UPDATE", "DELETE"]);
    expect(a.eventos.some((e) => e.id === reservaB.id)).toBe(false);
    expect(b.eventos.some((e) => e.id === reservaA.id)).toBe(false);
    expect(b.eventos.map((e) => e.op)).toEqual(["INSERT"]);

    unsubA();
    unsubB();
  });

  it("depois de unsubscribe o assinante para de receber", async () => {
    const a = coletor();
    const sentinela = coletor();
    const unsubA = hub.subscribe(fa.businessId, a.cb);
    unsubA();
    const unsubSentinela = hub.subscribe(fa.businessId, sentinela.cb);

    const [reserva] = await createBooking(admin, fa, "2035-10-11T10:00:00-03:00");
    await esperar(sentinela.eventos, (e) => e.id === reserva.id);
    expect(a.eventos).toEqual([]);

    unsubSentinela();
  });

  it("dois assinantes do mesmo negócio recebem o mesmo evento, e cancelar um não afeta o outro", async () => {
    const primeiro = coletor();
    const segundo = coletor();
    const unsub1 = hub.subscribe(fa.businessId, primeiro.cb);
    const unsub2 = hub.subscribe(fa.businessId, segundo.cb);
    unsub1();

    const [reserva] = await createBooking(admin, fa, "2035-10-12T10:00:00-03:00");
    await esperar(segundo.eventos, (e) => e.id === reserva.id);
    expect(primeiro.eventos).toEqual([]);

    unsub2();
  });

  it("evento malformado no canal é ignorado e o hub segue entregando os próximos", async () => {
    const a = coletor();
    const unsub = hub.subscribe(fa.businessId, a.cb);

    await admin`select pg_notify('booking_changes', 'nao-e-json')`;
    await admin`select pg_notify('booking_changes', ${JSON.stringify({ op: "XPTO", id: "x", business_id: fa.businessId })})`;

    const [reserva] = await createBooking(admin, fa, "2035-10-13T10:00:00-03:00");
    await esperar(a.eventos, (e) => e.id === reserva.id && e.op === "INSERT");
    expect(a.eventos.every((e) => e.op === "INSERT" || e.op === "UPDATE" || e.op === "DELETE")).toBe(true);

    unsub();
  });
});
