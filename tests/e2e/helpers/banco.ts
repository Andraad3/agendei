/**
 * Dados de teste via SQL direto (postgres, DATABASE_URL), com slugs e e-mails aleatórios.
 * O usuário dono é criado pela admin API do Supabase (auth.users exige hash de senha e o
 * fluxo de conta; o restante do negócio é SQL puro).
 */
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { FUSO } from "./datas";

const DATABASE_URL = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY ?? "CHAVE_LOCAL_DO_SUPABASE_REMOVIDA";

export type Sql = postgres.Sql;

let conexao: Sql | undefined;
/** Conexão compartilhada do processo do teste. `idle_timeout` fecha as ociosas para o processo sair. */
export function sql(): Sql {
  conexao ??= postgres(DATABASE_URL, { max: 2, idle_timeout: 5, onnotice: () => {} });
  return conexao;
}

function admin() {
  return createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Sufixo curto e aleatório para slugs e e-mails de teste. */
export function sufixo(): string {
  return crypto.randomUUID().slice(0, 8);
}

export type Dono = { id: string; email: string };

/** Cria um usuário dono confirmado (sem senha: o login de verdade é pelo magic link). */
export async function criarDono(rotulo = "dono"): Promise<Dono> {
  const email = `${rotulo}-${sufixo()}@example.test`;
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password: `senha-${crypto.randomUUID()}`,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`createUser falhou: ${error?.message}`);
  return { id: data.user.id, email };
}

/** Negócio completo: 2 profissionais, 2 serviços, vínculos e expediente de seg a dom, 09:00–18:00. */
export type Negocio = {
  id: string;
  slug: string;
  nome: string;
  dono: Dono;
  zeId: string; // Zé: faz Corte e Barba
  carlosId: string; // Carlos: faz só Corte
  corteId: string; // Corte, 30 min, R$ 40,00
  barbaId: string; // Barba, 20 min, R$ 25,00
};

export async function criarNegocio(opcoes: { rotulo?: string } = {}): Promise<Negocio> {
  const banco = sql();
  const dono = await criarDono(opcoes.rotulo ?? "dono-negocio");
  const slug = `e2e-${sufixo()}`;
  const nome = `Negócio E2E ${slug}`;

  const [biz] = await banco<{ id: string }[]>`
    insert into public.businesses (owner_id, name, slug, timezone, min_notice_minutes, buffer_minutes)
    values (${dono.id}::uuid, ${nome}, ${slug}, ${FUSO}, 60, 10)
    returning id`;
  const [ze] = await banco<{ id: string }[]>`
    insert into public.staff (business_id, name, email) values (${biz.id}::uuid, 'Zé', 'ze@example.test') returning id`;
  const [carlos] = await banco<{ id: string }[]>`
    insert into public.staff (business_id, name, email) values (${biz.id}::uuid, 'Carlos', 'carlos@example.test') returning id`;
  const [corte] = await banco<{ id: string }[]>`
    insert into public.services (business_id, name, duration_minutes, price_cents)
    values (${biz.id}::uuid, 'Corte', 30, 4000) returning id`;
  const [barba] = await banco<{ id: string }[]>`
    insert into public.services (business_id, name, duration_minutes, price_cents)
    values (${biz.id}::uuid, 'Barba', 20, 2500) returning id`;
  await banco`
    insert into public.staff_services (staff_id, service_id) values
      (${ze.id}::uuid, ${corte.id}::uuid), (${ze.id}::uuid, ${barba.id}::uuid), (${carlos.id}::uuid, ${corte.id}::uuid)`;
  for (const staffId of [ze.id, carlos.id]) {
    await banco`
      insert into public.working_hours (staff_id, weekday, start_time, end_time)
      select ${staffId}::uuid, d, time '09:00', time '18:00' from generate_series(0, 6) as d`;
  }

  return {
    id: biz.id,
    slug,
    nome,
    dono,
    zeId: ze.id,
    carlosId: carlos.id,
    corteId: corte.id,
    barbaId: barba.id,
  };
}

/**
 * Remove um negócio e tudo o que ele gerou: jobs das reservas (a fila não tem FK), o negócio
 * (cascata: reservas, equipe, serviços) e o usuário dono.
 */
export async function apagarNegocio(negocio: Pick<Negocio, "id" | "dono">) {
  const banco = sql();
  await banco`
    delete from public.jobs
    where payload->>'booking_id' in (select id::text from public.bookings where business_id = ${negocio.id}::uuid)`;
  await banco`delete from public.businesses where id = ${negocio.id}::uuid`;
  await apagarDono(negocio.dono.id);
}

/** Remove o usuário dono (e qualquer negócio dele que ainda exista). */
export async function apagarDono(idOuEmail: string) {
  const banco = sql();
  const [usuario] = await banco<{ id: string }[]>`
    select id from auth.users where id::text = ${idOuEmail} or email = ${idOuEmail}`;
  if (!usuario) return;
  await banco`
    delete from public.jobs
    where payload->>'booking_id' in (
      select b.id::text from public.bookings b join public.businesses n on n.id = b.business_id
      where n.owner_id = ${usuario.id}::uuid)`;
  await banco`delete from public.businesses where owner_id = ${usuario.id}::uuid`;
  await admin().auth.admin.deleteUser(usuario.id);
}

/** Reserva direta pela RPC `create_booking` (como o formulário público faria). Devolve o id. */
export async function criarReserva(
  negocio: Pick<Negocio, "id" | "corteId" | "zeId">,
  inicio: string,
  cliente: { nome: string; email: string; telefone?: string },
): Promise<string> {
  const [linha] = await sql()<{ id: string }[]>`
    select id from public.create_booking(
      ${negocio.id}::uuid, ${negocio.corteId}::uuid, ${negocio.zeId}::uuid, ${inicio}::timestamptz,
      ${cliente.nome}::text, ${cliente.email}::text, ${cliente.telefone ?? "+5511999990000"}::text)`;
  return linha.id;
}

export type LinhaReserva = {
  id: string;
  status: string;
  staff_id: string;
  service_id: string;
  customer_name: string;
  customer_email: string;
};

export async function lerReserva(id: string): Promise<LinhaReserva> {
  const [linha] = await sql()<LinhaReserva[]>`
    select id, status, staff_id, service_id, customer_name, customer_email
    from public.bookings where id = ${id}::uuid`;
  if (!linha) throw new Error(`reserva ${id} não encontrada`);
  return linha;
}

export type LinhaJob = { type: string; idempotency_key: string; done_at: Date | null; run_at: Date };

/** Jobs de uma reserva (pelo `booking_id` do payload), em ordem estável. */
export async function jobsDaReserva(bookingId: string): Promise<LinhaJob[]> {
  return sql()<LinhaJob[]>`
    select type, idempotency_key, done_at, run_at
    from public.jobs
    where payload->>'booking_id' = ${bookingId}
    order by type`;
}

/** Espera (com polling curto) até um predicado sobre o banco ser verdadeiro. Útil após ações assíncronas. */
export async function esperarNoBanco<T>(
  consulta: () => Promise<T>,
  pronto: (valor: T) => boolean,
  timeoutMs = 10_000,
): Promise<T> {
  const inicio = Date.now();
  let valor = await consulta();
  while (!pronto(valor)) {
    if (Date.now() - inicio > timeoutMs) throw new Error("condição no banco não aconteceu a tempo");
    await new Promise((r) => setTimeout(r, 250));
    valor = await consulta();
  }
  return valor;
}

export async function fecharBanco() {
  if (conexao) {
    await conexao.end({ timeout: 5 });
    conexao = undefined;
  }
}

/** Id da reserva criada pelo formulário público (o e-mail do cliente é aleatório por teste). */
export async function buscarReservaPorEmail(email: string): Promise<string | null> {
  const [linha] = await sql()<{ id: string }[]>`
    select id from public.bookings where customer_email = ${email} order by created_at desc limit 1`;
  return linha?.id ?? null;
}
