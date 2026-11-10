import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

// Padrões do Supabase local (ver .env.example). Podem ser sobrescritos por env.
export const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
export const PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  "CHAVE_LOCAL_DO_SUPABASE_REMOVIDA";
export const SECRET_KEY =
  process.env.SUPABASE_SECRET_KEY ?? "CHAVE_LOCAL_DO_SUPABASE_REMOVIDA";

export const TZ = "America/Sao_Paulo";

export type Sql = postgres.Sql;

/** Conexão SQL direta (como postgres, bypass de RLS). */
export function connect(max = 1): Sql {
  return postgres(DATABASE_URL, { max, onnotice: () => {} });
}

/** Cliente Supabase: `anon` (chave publicável) ou admin (chave secreta, bypass de RLS). */
export function anonClient() {
  return createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function adminClient() {
  return createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function randomSlug(prefix = "test") {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

/** Erro retornado pelo Postgres (postgres.js) quando a promise falha; `null` se passou. */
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

/** Cria um dono real em auth.users pela admin API (com senha, para login). */
export async function createOwner(label = "owner"): Promise<Owner> {
  const email = `${label}-${crypto.randomUUID().slice(0, 8)}@example.test`;
  const password = `pw-${crypto.randomUUID()}`;
  const { data, error } = await adminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`createUser falhou: ${error?.message}`);
  return { id: data.user.id, email, password };
}

export async function deleteOwner(id: string) {
  await adminClient().auth.admin.deleteUser(id);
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
 * Cria um negócio completo com slug aleatório:
 * 2 profissionais, 2 serviços, vínculos e horário de seg a dom, 09:00–18:00 (hora local).
 */
export async function createFixture(sql: Sql, ownerId: string, opts: { minNotice?: number } = {}): Promise<Fixture> {
  const slug = randomSlug();
  const [biz] = await sql<{ id: string }[]>`
    insert into public.businesses (owner_id, name, slug, timezone, min_notice_minutes, buffer_minutes)
    values (${ownerId}, ${"Negócio " + slug}, ${slug}, ${TZ}, ${opts.minNotice ?? 60}, 10)
    returning id`;
  const [zé] = await sql<{ id: string }[]>`
    insert into public.staff (business_id, name, email) values (${biz.id}, 'Zé', 'ze@example.test') returning id`;
  const [carlos] = await sql<{ id: string }[]>`
    insert into public.staff (business_id, name, email) values (${biz.id}, 'Carlos', 'carlos@example.test') returning id`;
  const [corte] = await sql<{ id: string }[]>`
    insert into public.services (business_id, name, duration_minutes, price_cents)
    values (${biz.id}, 'Corte', 30, 4000) returning id`;
  const [barba] = await sql<{ id: string }[]>`
    insert into public.services (business_id, name, duration_minutes, price_cents)
    values (${biz.id}, 'Barba', 20, 2500) returning id`;
  await sql`
    insert into public.staff_services (staff_id, service_id) values
      (${zé.id}, ${corte.id}), (${zé.id}, ${barba.id}), (${carlos.id}, ${corte.id})`;
  for (const staffId of [zé.id, carlos.id]) {
    await sql`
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
export async function deleteBusinesses(sql: Sql, ids: string[]) {
  if (ids.length === 0) return;
  await sql`delete from public.businesses where id = any(${ids}::uuid[])`;
}

/** Chama a RPC. Usa o instante ISO informado (com offset explícito). */
export function createBooking(
  sql: Sql,
  f: { businessId: string; serviceId: string; staffId: string },
  start: string,
  customer: { name?: string; email?: string; phone?: string } = {},
) {
  return sql`
    select * from public.create_booking(
      ${f.businessId}::uuid, ${f.serviceId}::uuid, ${f.staffId}::uuid, ${start}::timestamptz,
      ${customer.name ?? "Cliente Teste"}::text,
      ${customer.email ?? "cliente@example.test"}::text,
      ${customer.phone ?? "+5511999999999"}::text)`;
}
