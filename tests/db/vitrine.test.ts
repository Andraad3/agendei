/**
 * Tarefa 6: ranking dos serviços da página pública. O anon recebe só os ids em ordem, e reservas
 * canceladas ou de outro negócio não contam.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Fixture,
  type Owner,
  type Sql,
  connectAdmin,
  connectApp,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
  withAnon,
} from "./helpers";

describe("get_service_ranking", () => {
  let admin: Sql;
  let pool: Sql;
  let dono: Owner;
  let f: Fixture;
  let segundo: string;

  const ranking = async () => {
    const [linha] = await withAnon(
      (tx) => tx<{ ranking: string[] }[]>`select public.get_service_ranking(${f.businessId}::uuid) as ranking`,
      pool,
    );
    return linha.ranking;
  };

  async function reservar(servico: string, horasAtras: number, status = "completed") {
    await admin`
      insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period, status)
      values (${f.businessId}::uuid, ${f.staffId}::uuid, ${servico}::uuid, 'Cliente', 'ranking@example.test', '+5511999990000',
        tstzrange(now() - make_interval(hours => ${horasAtras}), now() - make_interval(hours => ${horasAtras}) + interval '20 min'), ${status})`;
  }

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(2);
    dono = await createOwner(admin, "ranking");
    f = await createFixture(admin, dono.id);
    const [linha] = await admin<{ id: string }[]>`
      insert into public.services (business_id, name, duration_minutes, price_cents)
      values (${f.businessId}::uuid, 'Aaa primeiro no alfabeto', 20, 1000) returning id`;
    segundo = linha.id;
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [f.businessId]);
    await deleteOwner(admin, dono.id);
    await admin.end({ timeout: 5 });
    await pool.end({ timeout: 5 });
  });

  it("sem reservas devolve lista vazia", async () => {
    expect(await ranking()).toEqual([]);
  });

  it("ordena pelo total de reservas e ignora as canceladas", async () => {
    await reservar(f.serviceId, 10);
    await reservar(segundo, 20);
    await reservar(segundo, 30);
    for (const horas of [40, 50, 60]) await reservar(f.serviceId, horas, "cancelled");
    expect(await ranking()).toEqual([segundo, f.serviceId]);
  });

  it("ignora reservas com mais de 90 dias", async () => {
    for (const dias of [100, 101, 102]) await reservar(f.serviceId, dias * 24);
    expect(await ranking()).toEqual([segundo, f.serviceId]);
  });
});
