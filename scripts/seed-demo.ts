/**
 * Seed de demonstração para produção (T9). Idempotente: rodar de novo deixa o mesmo estado.
 *
 *   pnpm seed:demo          (lê .env.local se existir; as variáveis do ambiente têm precedência)
 *
 * O que faz:
 *   1. Dono demo: cria ou atualiza DEMO_OWNER_EMAIL / DEMO_OWNER_PASSWORD (e-mail confirmado).
 *   2. Negócio `barbearia-do-ze` (America/Sao_Paulo), com 2 profissionais, 3 serviços e
 *      expediente seg–sáb 09:00–18:00.
 *   3. Reservas de demonstração relativas a hoje: os próximos 6 dias de funcionamento,
 *      2 por dia. Antes de criar, apaga só as reservas demo antigas (cliente com e-mail
 *      @demo.agendei.app) e os jobs delas. Reservas reais de visitantes nunca são tocadas.
 *
 * Variáveis: SUPABASE_URL (ou NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SECRET_KEY (admin API),
 * DATABASE_URL (Postgres; em produção, a conexão direta ou o pooler de sessão),
 * DEMO_OWNER_EMAIL, DEMO_OWNER_PASSWORD.
 */
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import postgres from "postgres";

const SLUG = "barbearia-do-ze";
const NOME_NEGOCIO = "Barbearia do Zé";
const FUSO = "America/Sao_Paulo";
const DOMINIO_CLIENTES_DEMO = "demo.agendei.app";
const DIAS_COM_RESERVAS = 6;
const MIN_AVISO = 60;
const BUFFER = 10;
const CANCELAMENTO = 120;

/** Equipe e serviços fixos (mesmos nomes do supabase/seed.sql). */
const EQUIPE = [
  { nome: "Zé", email: "ze@example.com" },
  { nome: "Carlos", email: "carlos@example.com" },
] as const;

const SERVICOS = [
  { nome: "Corte", duracao: 30, precoCentavos: 4000 },
  { nome: "Barba", duracao: 20, precoCentavos: 2500 },
  { nome: "Corte + barba", duracao: 50, precoCentavos: 6000 },
] as const;

/** Quem faz o quê: Zé faz tudo; Carlos faz corte e barba. */
const VINCULOS: Record<string, string[]> = {
  Zé: ["Corte", "Barba", "Corte + barba"],
  Carlos: ["Corte", "Barba"],
};

/** Expediente: seg (1) a sáb (6), 09:00–18:00, para os dois profissionais. */
const DIAS_DE_EXPEDIENTE = [1, 2, 3, 4, 5, 6];

/**
 * Dois padrões de dia, alternados. Horários escolhidos para não cair nas reservas do
 * supabase/seed.sql (que também existem no banco local). Conflito, se houver, é pulado.
 */
const PADROES: { profissional: string; servico: string; hora: string }[][] = [
  [
    { profissional: "Zé", servico: "Corte", hora: "09:00" },
    { profissional: "Carlos", servico: "Barba", hora: "16:00" },
  ],
  [
    { profissional: "Zé", servico: "Corte + barba", hora: "13:00" },
    { profissional: "Carlos", servico: "Corte", hora: "17:00" },
  ],
];

const CLIENTES_DEMO = [
  { nome: "Rafael Mendes", usuario: "rafael" },
  { nome: "Thiago Albuquerque", usuario: "thiago" },
  { nome: "André Nogueira", usuario: "andre" },
  { nome: "Felipe Duarte", usuario: "felipe" },
  { nome: "Gustavo Prado", usuario: "gustavo" },
  { nome: "Henrique Lima", usuario: "henrique" },
  { nome: "Leandro Faria", usuario: "leandro" },
  { nome: "Mateus Teixeira", usuario: "mateus" },
  { nome: "Bruno Cardoso", usuario: "bruno" },
  { nome: "Diego Ramos", usuario: "diego" },
  { nome: "Vinícius Melo", usuario: "vinicius" },
  { nome: "Caio Batista", usuario: "caio" },
];

function exigir(nome: string, valor: string | undefined): string {
  if (!valor) throw new Error(`${nome} é obrigatório (defina no ambiente ou em .env.local)`);
  return valor;
}

async function garantirDono(
  sql: postgres.Sql,
  admin: SupabaseClient,
  email: string,
  senha: string,
): Promise<string> {
  const [existente] = await sql<{ id: string }[]>`select id from auth.users where email = ${email}`;
  if (existente) {
    const { error } = await admin.auth.admin.updateUserById(existente.id, {
      password: senha,
      email_confirm: true,
    });
    if (error) throw new Error(`não consegui atualizar o dono demo: ${error.message}`);
    return existente.id;
  }
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: senha,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`não consegui criar o dono demo: ${error?.message}`);
  return data.user.id;
}

async function garantirNegocio(tx: postgres.ISql, donoId: string): Promise<string> {
  const [outro] = await tx<{ slug: string }[]>`
    select slug from public.businesses where owner_id = ${donoId}::uuid and slug <> ${SLUG}`;
  if (outro) {
    throw new Error(
      `o dono demo já tem outro negócio ("${outro.slug}"); um dono tem um negócio no MVP`,
    );
  }

  const [negocio] = await tx<{ id: string }[]>`
    insert into public.businesses
      (owner_id, name, slug, timezone, min_notice_minutes, buffer_minutes, cancel_notice_minutes)
    values (${donoId}::uuid, ${NOME_NEGOCIO}, ${SLUG}, ${FUSO}, ${MIN_AVISO}, ${BUFFER}, ${CANCELAMENTO})
    on conflict (slug) do update set
      owner_id = excluded.owner_id,
      name = excluded.name,
      timezone = excluded.timezone,
      min_notice_minutes = excluded.min_notice_minutes,
      buffer_minutes = excluded.buffer_minutes,
      cancel_notice_minutes = excluded.cancel_notice_minutes
    returning id`;
  return negocio.id;
}

async function garantirEquipeEServicos(
  tx: postgres.ISql,
  negocioId: string,
): Promise<{ staff: Record<string, string>; servicos: Record<string, string> }> {
  const staff: Record<string, string> = {};
  for (const pessoa of EQUIPE) {
    // staff não tem unique por (negócio, nome): busca pelo nome antes de inserir.
    const existente = await tx<{ id: string }[]>`
      select id from public.staff
       where business_id = ${negocioId}::uuid and name = ${pessoa.nome}
       order by created_at limit 1`;
    let id: string;
    if (existente[0]) {
      id = existente[0].id;
      await tx`update public.staff set active = true, email = ${pessoa.email} where id = ${id}::uuid`;
    } else {
      const [linha] = await tx<{ id: string }[]>`
        insert into public.staff (business_id, name, email, active)
        values (${negocioId}::uuid, ${pessoa.nome}, ${pessoa.email}, true)
        returning id`;
      id = linha.id;
    }
    staff[pessoa.nome] = id;
  }

  const servicos: Record<string, string> = {};
  for (const s of SERVICOS) {
    const existente = await tx<{ id: string }[]>`
      select id from public.services where business_id = ${negocioId}::uuid and name = ${s.nome}
      order by created_at limit 1`;
    let id: string;
    if (existente[0]) {
      id = existente[0].id;
      await tx`
        update public.services
           set duration_minutes = ${s.duracao}, price_cents = ${s.precoCentavos}, active = true
         where id = ${id}::uuid`;
    } else {
      const [linha] = await tx<{ id: string }[]>`
        insert into public.services (business_id, name, duration_minutes, price_cents, active)
        values (${negocioId}::uuid, ${s.nome}, ${s.duracao}, ${s.precoCentavos}, true)
        returning id`;
      id = linha.id;
    }
    servicos[s.nome] = id;
  }

  // Vínculos e expediente: refeitos do zero (não há FK de reserva para eles).
  for (const [pessoa, nomes] of Object.entries(VINCULOS)) {
    await tx`delete from public.staff_services where staff_id = ${staff[pessoa]}::uuid`;
    for (const nome of nomes) {
      await tx`
        insert into public.staff_services (staff_id, service_id)
        values (${staff[pessoa]}::uuid, ${servicos[nome]}::uuid)
        on conflict do nothing`;
    }
  }
  for (const staffId of Object.values(staff)) {
    await tx`delete from public.working_hours where staff_id = ${staffId}::uuid`;
    for (const dia of DIAS_DE_EXPEDIENTE) {
      await tx`
        insert into public.working_hours (staff_id, weekday, start_time, end_time)
        values (${staffId}::uuid, ${dia}, time '09:00', time '18:00')`;
    }
  }

  return { staff, servicos };
}

/** Os próximos dias de funcionamento (seg–sáb), a partir de amanhã no fuso do negócio. */
async function diasDeDemonstracao(tx: postgres.ISql): Promise<string[]> {
  const linhas = await tx<{ dia: string }[]>`
    select to_char(d, 'YYYY-MM-DD') as dia
      from (
        select ((now() at time zone ${FUSO})::date + n) as d
          from generate_series(1, 21) as n
      ) s
     where extract(dow from d) <> 0
     order by d
     limit ${DIAS_COM_RESERVAS}`;
  return linhas.map((l) => l.dia);
}

type Relatorio = { apagadas: number; criadas: number; puladas: number };

async function recriarReservasDemo(
  tx: postgres.ISql,
  negocioId: string,
  ids: { staff: Record<string, string>; servicos: Record<string, string> },
): Promise<Relatorio> {
  const filtroDemo = `%@${DOMINIO_CLIENTES_DEMO}`;
  // Jobs primeiro (a fila não tem FK para bookings), depois as reservas demo.
  await tx`
    delete from public.jobs
     where payload->>'booking_id' in (
       select id::text from public.bookings
        where business_id = ${negocioId}::uuid and customer_email like ${filtroDemo})`;
  const [{ apagadas }] = await tx<{ apagadas: number }[]>`
    with removidas as (
      delete from public.bookings
       where business_id = ${negocioId}::uuid and customer_email like ${filtroDemo}
       returning 1
    )
    select count(*)::int as apagadas from removidas`;

  const dias = await diasDeDemonstracao(tx);
  let criadas = 0;
  let puladas = 0;
  let cliente = 0;

  for (const [indiceDia, dia] of dias.entries()) {
    const padrao = PADROES[indiceDia % PADROES.length];
    for (const item of padrao) {
      const servico = SERVICOS.find((s) => s.nome === item.servico)!;
      const pessoa = CLIENTES_DEMO[cliente % CLIENTES_DEMO.length];
      cliente += 1;

      // Insere só se o profissional estiver livre, com o buffer de cada lado.
      const inseridas = await tx<{ id: string }[]>`
        with novo as (
          select tstzrange(inicio, inicio + make_interval(mins => ${servico.duracao}::int), '[)') as periodo
            from (select ((${dia}::date + ${item.hora}::time) at time zone ${FUSO}::text) as inicio) x
        )
        insert into public.bookings
          (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period)
        select ${negocioId}::uuid,
               ${ids.staff[item.profissional]}::uuid,
               ${ids.servicos[item.servico]}::uuid,
               ${pessoa.nome},
               ${`${pessoa.usuario}@${DOMINIO_CLIENTES_DEMO}`},
               ${`+5511999${String(cliente).padStart(6, "0")}`},
               novo.periodo
          from novo
         where not exists (
           select 1 from public.bookings b
            where b.staff_id = ${ids.staff[item.profissional]}::uuid
              and b.status = 'confirmed'
              and b.period && tstzrange(
                    lower(novo.periodo) - make_interval(mins => ${BUFFER}::int),
                    upper(novo.periodo) + make_interval(mins => ${BUFFER}::int),
                    '[)'))
        returning id`;

      if (inseridas.length > 0) criadas += 1;
      else puladas += 1;
    }
  }

  return { apagadas, criadas, puladas };
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");

  const supabaseUrl = exigir("SUPABASE_URL", process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL);
  const secretKey = exigir("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY);
  const databaseUrl = exigir("DATABASE_URL", process.env.DATABASE_URL);
  const email = exigir("DEMO_OWNER_EMAIL", process.env.DEMO_OWNER_EMAIL).trim().toLowerCase();
  const senha = exigir("DEMO_OWNER_PASSWORD", process.env.DEMO_OWNER_PASSWORD);

  const admin = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // prepare: false para funcionar atrás do pooler de transação do Supabase (porta 6543).
  const sql = postgres(databaseUrl, { max: 1, prepare: false, onnotice: () => {} });

  try {
    const donoId = await garantirDono(sql, admin, email, senha);

    const relatorio = await sql.begin(async (tx) => {
      const negocioId = await garantirNegocio(tx, donoId);
      const ids = await garantirEquipeEServicos(tx, negocioId);
      const reservas = await recriarReservasDemo(tx, negocioId, ids);
      const [contagem] = await tx<{ total: number; demo: number }[]>`
        select count(*)::int as total,
               count(*) filter (where customer_email like ${`%@${DOMINIO_CLIENTES_DEMO}`})::int as demo
          from public.bookings where business_id = ${negocioId}::uuid and status = 'confirmed'`;
      const [expediente] = await tx<{ n: number }[]>`
        select count(*)::int as n from public.working_hours wh
          join public.staff s on s.id = wh.staff_id where s.business_id = ${negocioId}::uuid`;
      return { negocioId, reservas, contagem, expediente: expediente.n, equipe: EQUIPE.length, servicos: SERVICOS.length };
    });

    console.log(`[seed-demo] dono demo: ${email} (confirmado, senha atualizada)`);
    console.log(
      `[seed-demo] negócio: ${SLUG} (${relatorio.negocioId}) · equipe: ${relatorio.equipe} · serviços: ${relatorio.servicos} · linhas de expediente: ${relatorio.expediente}`,
    );
    console.log(
      `[seed-demo] reservas demo: apagadas=${relatorio.reservas.apagadas} criadas=${relatorio.reservas.criadas} puladas por conflito=${relatorio.reservas.puladas}`,
    );
    console.log(
      `[seed-demo] reservas confirmadas no negócio: total=${relatorio.contagem.total} (demo=${relatorio.contagem.demo})`,
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error("[seed-demo] falha:", err instanceof Error ? err.message : err);
  process.exit(1);
});
