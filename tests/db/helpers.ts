import type postgres from "postgres";
import { hashPassword } from "@/lib/auth/password";
import { createSql, DEFAULT_DATABASE_URL, type Papel, type Sql, withAnon, withOwner, withStaff, withWorker, type Tx } from "@/lib/db/client";

export type { Sql, Tx };

export const TZ = "America/Sao_Paulo";
export const ADMIN_URL =
  process.env.DATABASE_ADMIN_URL ?? "postgresql://postgres:postgres@127.0.0.1:5433/agendei";
export const APP_URL = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;

/** Superusuário (DATABASE_ADMIN_URL): só para preparar dados e verificar o banco por fora das regras. */
export function connectAdmin(max = 2): Sql {
  return createSql({ url: ADMIN_URL, max });
}

/** Pool do app (agendei_app), como o servidor usa. Sem papel: cada operação escolhe o seu. */
export function connectApp(max = 2): Sql {
  return createSql({ url: APP_URL, max });
}

/** Sessão com papel fixo na conexão (ex.: agendei_worker), como o worker de produção. */
export function connectAs(papel: Papel, max = 1): Sql {
  return createSql({ url: APP_URL, max, papel });
}

export function randomSlug(prefix = "test") {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

/** Erro do Postgres (postgres.js) quando a promise falha; `null` se passou. */
export async function captureError(p: PromiseLike<unknown>): Promise<postgres.PostgresError | null> {
  try {
    await p;
    return null;
  } catch (err) {
    return err as postgres.PostgresError;
  }
}

export interface Owner {
  id: string;
  email: string;
  password: string;
}

/** Cria um dono em public.users (senha real, argon2id, para os testes de login). */
export async function createOwner(admin: Sql, label = "owner"): Promise<Owner> {
  const email = `${label}-${crypto.randomUUID().slice(0, 8)}@example.test`;
  const password = `pw-${crypto.randomUUID()}`;
  const [row] = await admin<{ id: string }[]>`
    insert into public.users (email, password_hash)
    values (${email}, ${await hashPassword(password)})
    returning id`;
  return { id: row.id, email, password };
}

/** Apaga o dono (cascata: negócios, reservas, sessões). */
export async function deleteOwner(admin: Sql, id: string) {
  await admin`delete from public.users where id = ${id}::uuid`;
}

export interface Fixture {
  businessId: string;
  slug: string;
  staffId: string; // Zé: faz o serviço 1 e 2
  staff2Id: string; // Carlos: faz só o serviço 1
  serviceId: string; // Corte, 30 min
  service2Id: string; // Barba, 20 min
}

/**
 * Negócio completo com slug aleatório: 2 profissionais, 2 serviços, vínculos e horário
 * de seg a dom, 09:00–18:00 (hora local). Buffer 10 min, antecedência 60 min.
 */
export async function createFixture(admin: Sql, ownerId: string, opts: { minNotice?: number } = {}): Promise<Fixture> {
  const slug = randomSlug();
  const [biz] = await admin<{ id: string }[]>`
    insert into public.businesses (owner_id, name, slug, timezone, min_notice_minutes, buffer_minutes)
    values (${ownerId}, ${"Negócio " + slug}, ${slug}, ${TZ}, ${opts.minNotice ?? 60}, 10)
    returning id`;
  const [zé] = await admin<{ id: string }[]>`
    insert into public.staff (business_id, name, email) values (${biz.id}, 'Zé', 'ze@example.test') returning id`;
  const [carlos] = await admin<{ id: string }[]>`
    insert into public.staff (business_id, name, email) values (${biz.id}, 'Carlos', 'carlos@example.test') returning id`;
  const [corte] = await admin<{ id: string }[]>`
    insert into public.services (business_id, name, duration_minutes, price_cents)
    values (${biz.id}, 'Corte', 30, 4000) returning id`;
  const [barba] = await admin<{ id: string }[]>`
    insert into public.services (business_id, name, duration_minutes, price_cents)
    values (${biz.id}, 'Barba', 20, 2500) returning id`;
  await admin`
    insert into public.staff_services (staff_id, service_id) values
      (${zé.id}, ${corte.id}), (${zé.id}, ${barba.id}), (${carlos.id}, ${corte.id})`;
  for (const staffId of [zé.id, carlos.id]) {
    await admin`
      insert into public.working_hours (staff_id, weekday, start_time, end_time)
      select ${staffId}::uuid, d, time '09:00', time '18:00' from generate_series(0, 6) as d`;
  }
  return {
    businessId: biz.id,
    slug,
    staffId: zé.id,
    staff2Id: carlos.id,
    serviceId: corte.id,
    service2Id: barba.id,
  };
}

/** Remove negócios de teste (cascata apaga filhos). */
export async function deleteBusinesses(admin: Sql, ids: string[]) {
  if (ids.length === 0) return;
  // jobs não têm FK para bookings: apaga os e-mails das reservas destes negócios antes.
  await admin`
    delete from public.jobs
    where payload->>'booking_id' in (
      select b.id::text from public.bookings b where b.business_id = any(${ids}::uuid[])
    )`;
  await admin`delete from public.businesses where id = any(${ids}::uuid[])`;
}

export type Customer = { name?: string; email?: string; phone?: string };

/** Chama create_booking na sessão dada (admin, tx de withAnon, etc.). */
export function createBooking(
  sql: Sql,
  f: { businessId: string; serviceId: string; staffId: string },
  start: string,
  customer: Customer = {},
) {
  return sql<{ id: string; business_id: string; status: string; customer_email: string }[]>`
    select * from public.create_booking(
      ${f.businessId}::uuid, ${f.serviceId}::uuid, ${f.staffId}::uuid, ${start}::timestamptz,
      ${customer.name ?? "Cliente Teste"}::text,
      ${customer.email ?? "cliente@example.test"}::text,
      ${customer.phone ?? "+5511999999999"}::text)`;
}

/** create_booking como a página pública: papel agendei_anon, numa transação. */
export function reservarComoAnon(
  pool: Sql,
  f: { businessId: string; serviceId: string; staffId: string },
  start: string,
  customer: Customer = {},
) {
  return withAnon((tx) => createBooking(tx as unknown as Sql, f, start, customer), pool);
}

export { withAnon, withOwner, withStaff, withWorker };
