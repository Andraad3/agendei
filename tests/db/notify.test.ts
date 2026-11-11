import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Fixture, type Owner, type Sql, connectAdmin, connectApp, createBooking, createFixture, createOwner, deleteBusinesses, deleteOwner, reservarComoAnon } from "./helpers";

// Tempo real: cada mudança em bookings vira NOTIFY 'booking_changes' com só ids (op, id, business_id).
// Quem escuta é o servidor (LISTEN); aqui testamos o banco.

type Evento = { op: string; id: string; business_id: string };

/** Espera um evento que bata com o predicado, ou falha por timeout. */
function esperar(eventos: Evento[], pred: (e: Evento) => boolean, ms = 5_000): Promise<Evento> {
  return new Promise((resolve, reject) => {
    const inicio = Date.now();
    const timer = setInterval(() => {
      const achado = eventos.find(pred);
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

describe("notify: LISTEN booking_changes", () => {
  let admin: Sql;
  let pool: Sql;
  let listener: Sql;
  let owner: Owner;
  let f: Fixture;
  const eventos: Evento[] = [];
  const brutos: string[] = [];

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(2);
    // Conexão própria para LISTEN (o postgres.js mantém a sessão escutando).
    listener = connectAdmin(1);
    owner = await createOwner(admin, "notify");
    f = await createFixture(admin, owner.id);
    await listener.listen(
      "booking_changes",
      (payload) => {
        brutos.push(payload);
        eventos.push(JSON.parse(payload) as Evento);
      },
      () => {},
    );
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [f.businessId]);
    await deleteOwner(admin, owner.id);
    await listener.end();
    await pool.end();
    await admin.end();
  });

  it("criar uma reserva gera INSERT com id e business_id, sem dados de cliente", async () => {
    const [b] = await reservarComoAnon(pool, f, "2035-08-10T10:00:00-03:00", {
      name: "Maria Segredo",
      email: "maria.segredo@example.test",
      phone: "+5511977776666",
    });

    const e = await esperar(eventos, (x) => x.id === b.id);
    expect(e).toEqual({ op: "INSERT", id: b.id, business_id: f.businessId });
    expect(Object.keys(e).sort()).toEqual(["business_id", "id", "op"]);

    const bruto = brutos.find((p) => p.includes(b.id))!;
    expect(bruto).not.toContain("Maria");
    expect(bruto).not.toContain("maria.segredo");
    expect(bruto).not.toContain("7776666");
  });

  it("cancelar a reserva gera UPDATE para o mesmo negócio", async () => {
    const [b] = await createBooking(admin, f, "2035-08-11T10:00:00-03:00");
    await esperar(eventos, (x) => x.id === b.id && x.op === "INSERT");

    await admin`update public.bookings set status = 'cancelled' where id = ${b.id}::uuid`;

    const e = await esperar(eventos, (x) => x.id === b.id && x.op === "UPDATE");
    expect(e.business_id).toBe(f.businessId);
  });

  it("apagar uma reserva gera DELETE com o id antigo", async () => {
    const [b] = await createBooking(admin, f, "2035-08-12T10:00:00-03:00");
    await esperar(eventos, (x) => x.id === b.id && x.op === "INSERT");

    await admin`delete from public.bookings where id = ${b.id}::uuid`;
    // jobs não têm FK para bookings: a limpeza dos e-mails dessa reserva é responsabilidade do teste.
    await admin`delete from public.jobs where payload->>'booking_id' = ${b.id}`;

    const e = await esperar(eventos, (x) => x.id === b.id && x.op === "DELETE");
    expect(e).toEqual({ op: "DELETE", id: b.id, business_id: f.businessId });
  });
});
