/**
 * Seed de demonstração (Postgres). Idempotente: rodar de novo deixa o mesmo estado.
 *
 *   pnpm seed:demo                                    (dev: lê .env.local se existir)
 *   docker compose --profile demo run --rm seed-demo  (produção; ver docs/DEPLOY.md)
 *
 * Conexão: DATABASE_ADMIN_URL (superusuário: o seed escreve em users/businesses/bookings, como o
 * migrador). O app e o worker nunca usam essa conexão.
 *
 * O que faz:
 *   1. Dono demo: cria ou atualiza DEMO_OWNER_EMAIL / DEMO_OWNER_PASSWORD (senha com argon2id).
 *   2. Negócio `barbearia-do-ze` (America/Sao_Paulo), com 2 profissionais, 3 serviços e
 *      expediente seg–sáb 09:00–18:00.
 *   2b. Conta do profissional (só com DEMO_STAFF_EMAIL e DEMO_STAFF_PASSWORD definidas): liga o
 *      Zé a essa conta, para entrar em /profissional. Sem as duas variáveis, nenhuma conta com
 *      senha conhecida é criada em produção.
 *   3. Reservas de demonstração relativas a hoje: os próximos 6 dias de funcionamento,
 *      2 por dia. Antes de criar, apaga só as reservas demo antigas (cliente com e-mail
 *      @demo.agendei.app) e os jobs delas. Reservas reais de visitantes nunca são tocadas.
 *
 *   4. Desempenho (E5), só com SEED_DEMO_ANALYTICS=1: 90 dias de eventos sintéticos (visitas,
 *      cliques, passos da reserva) com curva semanal, e reservas passadas concluídas, faltas e
 *      canceladas. Idempotente: apaga só o que ele mesmo gerou (ver seedAnalyticsDemo).
 *
 * Variáveis: DATABASE_ADMIN_URL, DEMO_OWNER_EMAIL, DEMO_OWNER_PASSWORD (e, opcionais,
DEMO_STAFF_EMAIL, DEMO_STAFF_PASSWORD, SEED_DEMO_PHOTOS, SEED_DEMO_ANALYTICS).
 */
import { existsSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { hashPassword } from "../lib/auth/password";
import { processarBanner, processarFotoDeGaleria } from "../lib/imagens/processar";
import { chaveDaFotoDoServico, chaveDoBanner } from "../lib/storage/chave";
import { obterArmazenamento } from "../lib/storage";
import type { Armazenamento } from "../lib/storage/tipos";
import sharp from "sharp";

const SLUG_PADRAO = "barbearia-do-ze";
const NOME_NEGOCIO = "Barbearia do Zé";
const FUSO = "America/Sao_Paulo";
const DOMINIO_CLIENTES_DEMO = "demo.agendei.app";
const DIAS_COM_RESERVAS = 6;
const MIN_AVISO = 60;
const BUFFER = 10;
const CANCELAMENTO = 120;
const PERFIL_PUBLICO = {
  bio: "Cortes clássicos e barba bem feita. Agende seu horário com a gente!",
  whatsapp: "5511900000000",
  instagram: "barbeariadoze",
  address: "Rua da Barbearia, 123 - São Paulo, SP",
  accentColor: "blue",
} as const;

/** Equipe e serviços fixos (mesmos nomes de db/seed.sql). */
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
 * Dois padrões de dia, alternados. Horários escolhidos para não cair nas reservas de db/seed.sql
 * (que também existem no banco de dev). Conflito, se houver, é pulado.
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

export type OpcoesSeed = {
  email: string;
  senha: string;
  /** Slug do negócio demo. Padrão: barbearia-do-ze. Os testes usam um slug próprio. */
  slug?: string;
  /** Conta do profissional demo (liga o Zé a ela). Sem isto, o Zé fica sem conta. */
  profissional?: { email: string; senha: string };
};

export type RelatorioSeed = {
  donoId: string;
  negocioId: string;
  reservas: { apagadas: number; criadas: number; puladas: number };
  confirmadasNoNegocio: { total: number; demo: number };
  linhasDeExpediente: number;
};

/** Cria ou atualiza a conta do profissional demo. Mesma regra do dono: senha regravada a cada execução. */
async function garantirContaDoProfissional(tx: postgres.ISql, email: string, senha: string): Promise<string> {
  const hash = await hashPassword(senha);
  const [linha] = await tx<{ id: string }[]>`
    insert into public.users (email, password_hash)
    values (${email}, ${hash})
    on conflict (email) do update set password_hash = excluded.password_hash
    returning id`;
  return linha.id;
}

/** Liga o Zé (primeiro profissional da demo) à conta do profissional, e tira a conta de qualquer outro profissional. */
async function ligarProfissionalDemo(
  tx: postgres.ISql,
  negocioId: string,
  staffId: string,
  contaId: string,
  email: string,
): Promise<void> {
  await tx`update public.staff set user_id = null where user_id = ${contaId}::uuid`;
  await tx`
    update public.staff set user_id = ${contaId}::uuid, email = ${email}
    where id = ${staffId}::uuid and business_id = ${negocioId}::uuid`;
}

/** Cria ou atualiza o dono demo. A senha é regravada a cada execução (hash novo, mesma conta). */
async function garantirDono(tx: postgres.ISql, email: string, senha: string): Promise<string> {
  const hash = await hashPassword(senha);
  const [linha] = await tx<{ id: string }[]>`
    insert into public.users (email, password_hash)
    values (${email}, ${hash})
    on conflict (email) do update set password_hash = excluded.password_hash
    returning id`;
  return linha.id;
}

async function garantirNegocio(tx: postgres.ISql, donoId: string, slug: string): Promise<string> {
  const [outro] = await tx<{ slug: string }[]>`
    select slug from public.businesses where owner_id = ${donoId}::uuid and slug <> ${slug}`;
  if (outro) {
    throw new Error(
      `o dono demo já tem outro negócio ("${outro.slug}"); um dono tem um negócio no MVP`,
    );
  }

  const [negocio] = await tx<{ id: string }[]>`
    insert into public.businesses
      (owner_id, name, slug, timezone, min_notice_minutes, buffer_minutes, cancel_notice_minutes, bio, whatsapp, instagram, address, accent_color)
    values (${donoId}::uuid, ${NOME_NEGOCIO}, ${slug}, ${FUSO}, ${MIN_AVISO}, ${BUFFER}, ${CANCELAMENTO}, ${PERFIL_PUBLICO.bio}, ${PERFIL_PUBLICO.whatsapp}, ${PERFIL_PUBLICO.instagram}, ${PERFIL_PUBLICO.address}, ${PERFIL_PUBLICO.accentColor})
    on conflict (slug) do update set
      owner_id = excluded.owner_id,
      name = excluded.name,
      timezone = excluded.timezone,
      min_notice_minutes = excluded.min_notice_minutes,
      buffer_minutes = excluded.buffer_minutes,
      cancel_notice_minutes = excluded.cancel_notice_minutes
      , bio = excluded.bio,
      whatsapp = excluded.whatsapp,
      instagram = excluded.instagram,
      address = excluded.address,
      accent_color = excluded.accent_color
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

async function recriarReservasDemo(
  tx: postgres.ISql,
  negocioId: string,
  ids: { staff: Record<string, string>; servicos: Record<string, string> },
): Promise<RelatorioSeed["reservas"]> {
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

/**
 * Aplica o seed inteiro numa transação. Recebe a conexão (superusuário) para o teste poder usar
 * um slug próprio. Devolve um relatório com contagens para o log.
 */
export async function seedDemo(sql: postgres.Sql, opcoes: OpcoesSeed): Promise<RelatorioSeed> {
  const email = opcoes.email.trim().toLowerCase();
  const slug = opcoes.slug ?? SLUG_PADRAO;

  return sql.begin(async (tx) => {
    const donoId = await garantirDono(tx, email, opcoes.senha);
    const negocioId = await garantirNegocio(tx, donoId, slug);
    const ids = await garantirEquipeEServicos(tx, negocioId);
    if (opcoes.profissional) {
      const contaId = await garantirContaDoProfissional(tx, opcoes.profissional.email.trim().toLowerCase(), opcoes.profissional.senha);
      await ligarProfissionalDemo(tx, negocioId, ids.staff["Zé"], contaId, opcoes.profissional.email.trim().toLowerCase());
    } else {
      // Sem conta configurada, o Zé não fica ligado a conta nenhuma (nem a uma de execução anterior).
      await tx`update public.staff set user_id = null where business_id = ${negocioId}::uuid and name = 'Zé'`;
    }
    const reservas = await recriarReservasDemo(tx, negocioId, ids);

    const [contagem] = await tx<{ total: number; demo: number }[]>`
      select count(*)::int as total,
             count(*) filter (where customer_email like ${`%@${DOMINIO_CLIENTES_DEMO}`})::int as demo
        from public.bookings where business_id = ${negocioId}::uuid and status = 'confirmed'`;
    const [expediente] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.working_hours wh
        join public.staff s on s.id = wh.staff_id where s.business_id = ${negocioId}::uuid`;

    return {
      donoId,
      negocioId,
      reservas,
      confirmadasNoNegocio: { total: contagem.total, demo: contagem.demo },
      linhasDeExpediente: expediente.n,
    };
  }) as Promise<RelatorioSeed>;
}

/** Serviços que recebem fotos de exemplo no seed (os da equipe demo). */
const SERVICOS_COM_FOTO_DEMO = SERVICOS.map((s) => s.nome);
const FOTOS_DEMO_POR_SERVICO = 2;
/** Cores da paleta do app (tokens de accent) para os gradientes das fotos de exemplo. */
const PARES_DE_COR = [
  ["#2563eb", "#9333ea"],
  ["#f97316", "#db2777"],
  ["#16a34a", "#0d9488"],
] as const;

/**
 * Fotos de exemplo dos serviços da demo (E3). Idempotente: serviço que já tem foto não recebe
 * outra. A imagem é um SVG desenhado aqui (gradiente da paleta com o nome do serviço), convertido
 * para PNG pelo sharp e reprocessado como qualquer foto (WebP, sem metadados). Nada é baixado.
 */
export async function seedFotosDemo(
  sql: postgres.Sql,
  negocioId: string,
  armazenamento: Armazenamento,
): Promise<{ criadas: number; jaTinham: number }> {
  const servicos = await sql<{ id: string; name: string }[]>`
    select id, name from public.services
     where business_id = ${negocioId}::uuid and name = any(${SERVICOS_COM_FOTO_DEMO}::text[])
     order by created_at, name`;

  let criadas = 0;
  let jaTinham = 0;
  for (const [indiceServico, servico] of servicos.entries()) {
    const [{ total }] = await sql<{ total: number }[]>`
      select count(*)::int as total from public.service_photos where service_id = ${servico.id}::uuid`;
    if (total > 0) {
      jaTinham += 1;
      continue;
    }

    for (let indice = 0; indice < FOTOS_DEMO_POR_SERVICO; indice += 1) {
      const retrato = indice % 2 === 1;
      const [corA, corB] = PARES_DE_COR[(indiceServico + indice) % PARES_DE_COR.length];
      const png = await sharp(Buffer.from(svgDeExemplo(servico.name, indice, corA, corB, retrato))).png().toBuffer();
      const foto = await processarFotoDeGaleria(new Uint8Array(png));

      const chave = chaveDaFotoDoServico(negocioId, servico.id);
      await armazenamento.put(chave, foto.buffer, "image/webp");
      await sql`
        insert into public.service_photos (business_id, service_id, key, alt, position, width, height)
        values (${negocioId}::uuid, ${servico.id}::uuid, ${chave}, ${`Exemplo: ${servico.name} (foto ${indice + 1})`},
                ${indice}, ${foto.width}, ${foto.height})`;
      criadas += 1;
    }
  }
  return { criadas, jaTinham };
}

/** SVG de exemplo: gradiente da paleta, nome do serviço no centro. Retrato ou paisagem. */
function svgDeExemplo(nome: string, indice: number, corA: string, corB: string, retrato: boolean): string {
  const largura = retrato ? 900 : 1200;
  const altura = retrato ? 1200 : 900;
  const escapado = nome.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${corA}"/>
      <stop offset="1" stop-color="${corB}"/>
    </linearGradient>
  </defs>
  <rect width="${largura}" height="${altura}" fill="url(#g)"/>
  <text x="50%" y="48%" font-family="sans-serif" font-size="${retrato ? 84 : 96}" font-weight="700" fill="#ffffff" text-anchor="middle">${escapado}</text>
  <text x="50%" y="58%" font-family="sans-serif" font-size="40" fill="#ffffff" fill-opacity="0.85" text-anchor="middle">Foto de exemplo ${indice + 1}</text>
</svg>`;
}

/**
 * Banner de exemplo (E4): gradiente da paleta com formas em SVG, convertido para PNG pelo sharp e
 * reprocessado como qualquer banner (WebP até 2000 px, sem metadados, com a cor média). Idempotente:
 * negócio que já tem banner não recebe outro. Nada é baixado.
 */
export async function seedBannerDemo(
  sql: postgres.Sql,
  negocioId: string,
  armazenamento: Armazenamento,
): Promise<{ criado: boolean }> {
  const [atual] = await sql<{ banner_key: string | null }[]>`
    select banner_key from public.businesses where id = ${negocioId}::uuid`;
  if (atual?.banner_key) return { criado: false };

  const png = await sharp(Buffer.from(svgDeBanner())).png().toBuffer();
  const banner = await processarBanner(new Uint8Array(png));

  const chave = chaveDoBanner(negocioId);
  await armazenamento.put(chave, banner.buffer, "image/webp");
  await sql`
    update public.businesses set banner_key = ${chave}, banner_tint = ${banner.tint}
     where id = ${negocioId}::uuid`;
  return { criado: true };
}

/** SVG do banner de exemplo: gradiente da paleta, círculos e faixas translúcidas (sem texto). */
function svgDeBanner(): string {
  const [corA, corB] = PARES_DE_COR[0];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <defs>
    <linearGradient id="fundo" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${corA}"/>
      <stop offset="1" stop-color="${corB}"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#fundo)"/>
  <circle cx="1280" cy="200" r="260" fill="#ffffff" fill-opacity="0.14"/>
  <circle cx="220" cy="760" r="340" fill="#ffffff" fill-opacity="0.1"/>
  <rect x="-200" y="430" width="2000" height="70" fill="#ffffff" fill-opacity="0.12" transform="rotate(-12 800 450)"/>
  <rect x="-200" y="560" width="2000" height="22" fill="#ffffff" fill-opacity="0.18" transform="rotate(-12 800 450)"/>
</svg>`;
}

/* ---------------------------------------------------------------------------------------------
 * Desempenho (E5): dados sintéticos para a demo do painel.
 *
 * Marcação (para o seed poder apagar só o que gerou, sem tocar em dados reais):
 *   - visitor_id dos eventos começa com PREFIXO_VISITANTE_DEMO (12 hex fixos);
 *   - reservas passadas têm e-mail @historico.demo.agendei.app (o seed das reservas demo, que usa
 *     @demo.agendei.app, não apaga estas).
 * Os números saem de um gerador com semente fixa: rodar de novo gera o mesmo histórico.
 * ------------------------------------------------------------------------------------------- */

const PREFIXO_VISITANTE_DEMO = "5e6d0de00000";
const DOMINIO_HISTORICO_DEMO = "historico.demo.agendei.app";
const DIAS_DE_HISTORICO = 90;
const SEMENTE_ANALYTICS = 20261117;
/** Visitantes por dia antes da curva semanal e da tendência de crescimento. */
const VISITANTES_BASE_POR_DIA = 22;
/** Fator por dia da semana (0 = domingo): sábado e sexta são os mais movimentados. */
const CURVA_SEMANAL = [0.7, 0.6, 0.8, 0.9, 1.0, 1.3, 1.6] as const;

/** Gerador pseudoaleatório determinístico (mulberry32): mesma semente, mesma sequência. */
function geradorDeNumeros(semente: number): () => number {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Identificador de visitante no formato do app (32 hex), com o prefixo que marca a demo. */
function visitanteSintetico(sorteio: () => number): string {
  let sufixo = "";
  for (let i = 0; i < 32 - PREFIXO_VISITANTE_DEMO.length; i += 1) {
    sufixo += Math.floor(sorteio() * 16).toString(16);
  }
  return PREFIXO_VISITANTE_DEMO + sufixo;
}

/** Hora local (SP, UTC-3 desde 2019) como instante UTC. */
function instanteLocal(dia: string, hora: number, minuto: number): Date {
  const [ano, mes, dia2] = dia.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia2, hora + 3, minuto));
}

function diaAnterior(dia: string, dias: number): string {
  const [ano, mes, d] = dia.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, d - dias));
  return data.toISOString().slice(0, 10);
}

export type RelatorioAnalytics = { eventos: number; reservasDeHistorico: number; apagados: { eventos: number; reservas: number } };

/**
 * Gera o histórico de analytics da demo: 90 dias de eventos e reservas passadas. Apaga antes só o
 * que este seed gerou (pela marcação acima) e recria. `hoje` é a data local do negócio.
 */
export async function seedAnalyticsDemo(
  sql: postgres.Sql,
  negocioId: string,
  hoje: string,
): Promise<RelatorioAnalytics> {
  return sql.begin(async (tx) => {
    const apagadosEventos = await tx<{ n: number }[]>`
      with removidos as (
        delete from public.analytics_events
         where business_id = ${negocioId}::uuid and visitor_id like ${PREFIXO_VISITANTE_DEMO + "%"}
        returning 1)
      select count(*)::int as n from removidos`;
    const apagadasReservas = await tx<{ n: number }[]>`
      with removidas as (
        delete from public.bookings
         where business_id = ${negocioId}::uuid and customer_email like ${"%@" + DOMINIO_HISTORICO_DEMO}
        returning 1)
      select count(*)::int as n from removidas`;

    const servicos = await tx<{ id: string; name: string }[]>`
      select id, name from public.services where business_id = ${negocioId}::uuid order by name`;
    const equipe = await tx<{ id: string; name: string }[]>`
      select id, name from public.staff where business_id = ${negocioId}::uuid and active order by name`;
    const duracao = new Map(
      (await tx<{ id: string; duration_minutes: number }[]>`
        select id, duration_minutes from public.services where business_id = ${negocioId}::uuid`).map((l) => [l.id, l.duration_minutes]),
    );

    const sorteio = geradorDeNumeros(SEMENTE_ANALYTICS);
    const eventos = gerarEventos(sorteio, hoje, servicos.map((s) => s.id), negocioId);
    for (let i = 0; i < eventos.length; i += 1000) {
      await tx`insert into public.analytics_events ${tx(eventos.slice(i, i + 1000), "business_id", "kind", "service_id", "step", "visitor_id", "occurred_at")}`;
    }

    const reservas = gerarReservasPassadas(sorteio, hoje, equipe, servicos, duracao);
    for (const r of reservas) {
      await tx`
        insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period, status, created_at)
        values (${negocioId}::uuid, ${r.staffId}::uuid, ${r.serviceId}::uuid, ${r.nome}, ${r.email}, ${r.telefone},
                tstzrange(${r.inicio}::timestamptz, ${r.fim}::timestamptz, '[)'), ${r.status}::public.booking_status,
                ${r.criadaEm}::timestamptz)`;
    }

    // Funil coerente: cada reserva da janela ganha a trilha de eventos do próprio visitante, antes do
    // created_at. Assim cada passo do funil conta pelo menos o que o seguinte conta.
    const janela = await tx<{ id: string; service_id: string; created_at: Date }[]>`
      select id, service_id, created_at from public.bookings
       where business_id = ${negocioId}::uuid and created_at >= now() - interval '90 days'
       order by created_at, id`;
    const funil = gerarEventosDoFunil(sorteio, janela.map((b) => ({ serviceId: b.service_id, criadaEm: b.created_at })), negocioId);
    for (let i = 0; i < funil.length; i += 1000) {
      await tx`insert into public.analytics_events ${tx(funil.slice(i, i + 1000), "business_id", "kind", "service_id", "step", "visitor_id", "occurred_at")}`;
    }

    return {
      eventos: eventos.length,
      reservasDeHistorico: reservas.length,
      apagados: { eventos: apagadosEventos[0].n, reservas: apagadasReservas[0].n },
    };
  }) as Promise<RelatorioAnalytics>;
}

type EventoGerado = { business_id: string; kind: string; service_id: string | null; step: string | null; visitor_id: string; occurred_at: Date };

/** Eventos de 90 dias: visitas com curva semanal, cliques em serviços e links, passos do funil. */
function gerarEventos(sorteio: () => number, hoje: string, servicoIds: string[], negocioId: string): EventoGerado[] {
  const eventos: EventoGerado[] = [];
  const linksPorTipo = [
    { kind: "whatsapp_click", chance: 0.05 },
    { kind: "instagram_click", chance: 0.02 },
    { kind: "map_click", chance: 0.04 },
    { kind: "share_click", chance: 0.02 },
  ] as const;

  for (let dia = DIAS_DE_HISTORICO - 1; dia >= 0; dia -= 1) {
    const data = diaAnterior(hoje, dia);
    const diaDaSemana = new Date(`${data}T12:00:00Z`).getUTCDay();
    // Tendência de crescimento ao longo dos 90 dias, com a curva semanal por cima.
    const crescimento = 0.7 + 0.6 * ((DIAS_DE_HISTORICO - 1 - dia) / (DIAS_DE_HISTORICO - 1));
    const visitantes = Math.round(VISITANTES_BASE_POR_DIA * CURVA_SEMANAL[diaDaSemana] * crescimento * (0.8 + 0.4 * sorteio()));

    for (let v = 0; v < visitantes; v += 1) {
      const visitor = visitanteSintetico(sorteio);
      // Horário de visita: mais concentrado no fim da tarde (18h-20h), com algum movimento de manhã.
      const hora = sorteio() < 0.5 ? 18 + Math.floor(sorteio() * 3) : 9 + Math.floor(sorteio() * 10);
      const minuto = Math.floor(sorteio() * 60);
      const inicio = instanteLocal(data, hora, minuto);
      const em = (minutos: number) => new Date(inicio.getTime() + minutos * 60_000);
      eventos.push({ business_id: negocioId, kind: "page_view", service_id: null, step: null, visitor_id: visitor, occurred_at: inicio });

      if (sorteio() < 0.45 && servicoIds.length > 0) {
        const servico = servicoIds[Math.floor(sorteio() * servicoIds.length)];
        eventos.push({ business_id: negocioId, kind: "service_click", service_id: servico, step: null, visitor_id: visitor, occurred_at: em(1) });
        eventos.push({ business_id: negocioId, kind: "step_view", service_id: servico, step: "profissional", visitor_id: visitor, occurred_at: em(1) });
        if (sorteio() < 0.6) {
          eventos.push({ business_id: negocioId, kind: "step_view", service_id: servico, step: "dia", visitor_id: visitor, occurred_at: em(2) });
        }
        if (sorteio() < 0.35) {
          eventos.push({ business_id: negocioId, kind: "step_view", service_id: servico, step: "horario", visitor_id: visitor, occurred_at: em(3) });
        }
        if (sorteio() < 0.2) {
          eventos.push({ business_id: negocioId, kind: "step_view", service_id: servico, step: "dados", visitor_id: visitor, occurred_at: em(4) });
        }
      }
      for (const link of linksPorTipo) {
        if (sorteio() < link.chance) {
          eventos.push({ business_id: negocioId, kind: link.kind, service_id: null, step: null, visitor_id: visitor, occurred_at: em(5) });
        }
      }
    }
  }
  return eventos;
}

type ReservaGerada = {
  staffId: string;
  serviceId: string;
  nome: string;
  email: string;
  telefone: string;
  inicio: Date;
  fim: Date;
  status: "completed" | "no_show" | "cancelled";
  criadaEm: Date;
};

/**
 * Trilha de funil de uma reserva: um visitante próprio, no mesmo dia, com página, passos e serviço,
 * tudo antes do created_at. Cada passo gerado aqui é do mesmo visitante, então o funil dos dias da
 * janela fica monotônico (visitantes ≥ serviço ≥ horário ≥ reservas).
 */
function gerarEventosDoFunil(
  sorteio: () => number,
  reservas: { serviceId: string; criadaEm: Date }[],
  negocioId: string,
): EventoGerado[] {
  const eventos: EventoGerado[] = [];
  for (const r of reservas) {
    const visitor = visitanteSintetico(sorteio);
    const em = (minutosAntes: number) => new Date(r.criadaEm.getTime() - minutosAntes * 60_000);
    const base = { business_id: negocioId, visitor_id: visitor };
    eventos.push({ ...base, kind: "page_view", service_id: null, step: null, occurred_at: em(40) });
    eventos.push({ ...base, kind: "step_view", service_id: r.serviceId, step: "profissional", occurred_at: em(35) });
    eventos.push({ ...base, kind: "service_click", service_id: r.serviceId, step: null, occurred_at: em(30) });
    eventos.push({ ...base, kind: "step_view", service_id: r.serviceId, step: "dia", occurred_at: em(25) });
    eventos.push({ ...base, kind: "step_view", service_id: r.serviceId, step: "horario", occurred_at: em(20) });
    eventos.push({ ...base, kind: "step_view", service_id: r.serviceId, step: "dados", occurred_at: em(15) });
    eventos.push({ ...base, kind: "step_view", service_id: r.serviceId, step: "confirmado", occurred_at: em(1) });
  }
  return eventos;
}

/** Reservas passadas (últimos 89 dias, sem domingo), com concluídas, faltas e canceladas. */
function gerarReservasPassadas(
  sorteio: () => number,
  hoje: string,
  equipe: { id: string; name: string }[],
  servicos: { id: string; name: string }[],
  duracao: Map<string, number>,
): ReservaGerada[] {
  const reservas: ReservaGerada[] = [];
  const ocupado = new Set<string>();
  let cliente = 0;
  // Primeiro dia do histórico: nenhuma reserva é criada antes do primeiro evento sintético.
  const primeiroDia = diaAnterior(hoje, DIAS_DE_HISTORICO - 1);
  const inicioDoHistorico = instanteLocal(primeiroDia, 0, 0);
  for (let dia = DIAS_DE_HISTORICO - 1; dia >= 1; dia -= 1) {
    const data = diaAnterior(hoje, dia);
    if (new Date(`${data}T12:00:00Z`).getUTCDay() === 0) continue;
    for (const hora of [9, 11, 14, 16]) {
      if (sorteio() < 0.35) continue;
      const pessoa = equipe[Math.floor(sorteio() * equipe.length)];
      // Carlos não faz Barba nem "Corte + barba" (ver VINCULOS); o Zé faz todos.
      const disponiveis = servicos.filter((s) => pessoa.name === "Zé" || s.name === "Corte" || s.name === "Barba");
      const servico = disponiveis[Math.floor(sorteio() * disponiveis.length)];
      const chave = `${pessoa.id}|${data}|${hora}`;
      if (ocupado.has(chave)) continue;
      ocupado.add(chave);
      const sorte = sorteio();
      const status = sorte < 0.72 ? "completed" : sorte < 0.84 ? "no_show" : "cancelled";
      const usuario = CLIENTES_DEMO[cliente % CLIENTES_DEMO.length];
      cliente += 1;
      const inicio = instanteLocal(data, hora, 0);
      const fim = new Date(inicio.getTime() + (duracao.get(servico.id) ?? 30) * 60_000);
      reservas.push({
        staffId: pessoa.id,
        serviceId: servico.id,
        nome: usuario.nome,
        email: `${usuario.usuario}@${DOMINIO_HISTORICO_DEMO}`,
        telefone: `+5511988${String(cliente).padStart(6, "0")}`,
        inicio,
        fim,
        status,
        // Criada de 0 a 7 dias antes do atendimento, no mesmo horário, espalhando as reservas pela janela.
        criadaEm: new Date(
          Math.max(inicio.getTime() - Math.floor(sorteio() * 8) * 86_400_000, inicioDoHistorico.getTime()),
        ),
      });
    }
  }
  return reservas;
}

function exigir(nome: string, valor: string | undefined): string {
  if (!valor) throw new Error(`${nome} é obrigatório (defina no ambiente ou em .env.local)`);
  return valor;
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");

  const adminUrl = exigir("DATABASE_ADMIN_URL", process.env.DATABASE_ADMIN_URL);
  const email = exigir("DEMO_OWNER_EMAIL", process.env.DEMO_OWNER_EMAIL);
  const senha = exigir("DEMO_OWNER_PASSWORD", process.env.DEMO_OWNER_PASSWORD);

  // Conta do profissional: só se as duas variáveis existirem (senão o Zé fica sem conta).
  const profissional =
    process.env.DEMO_STAFF_EMAIL && process.env.DEMO_STAFF_PASSWORD
      ? { email: process.env.DEMO_STAFF_EMAIL, senha: process.env.DEMO_STAFF_PASSWORD }
      : undefined;

  const sql = postgres(adminUrl, { max: 1, onnotice: () => {} });
  try {
    const relatorio = await seedDemo(sql, { email, senha, profissional });
    // Fotos dos serviços (E3): desligado por padrão. Gera imagens locais, sem baixar nada da internet.
    if (process.env.SEED_DEMO_PHOTOS === "1") {
      const fotos = await seedFotosDemo(sql, relatorio.negocioId, obterArmazenamento());
      console.log(`[seed-demo] fotos dos serviços: criadas=${fotos.criadas} serviços já com fotos=${fotos.jaTinham}`);
      // Banner de fundo da página pública (E4), na mesma opção das fotos.
      const banner = await seedBannerDemo(sql, relatorio.negocioId, obterArmazenamento());
      console.log(`[seed-demo] banner de fundo: ${banner.criado ? "criado" : "já existia"}`);
    }
    // Desempenho (E5): histórico de eventos e reservas passadas. Desligado por padrão.
    if (process.env.SEED_DEMO_ANALYTICS === "1") {
      const hoje = (await sql<{ dia: string }[]>`select to_char(now() at time zone ${FUSO}::text, 'YYYY-MM-DD') as dia`)[0].dia;
      const analytics = await seedAnalyticsDemo(sql, relatorio.negocioId, hoje);
      console.log(
        `[seed-demo] desempenho: eventos=${analytics.eventos} (apagados ${analytics.apagados.eventos}) · reservas passadas=${analytics.reservasDeHistorico} (apagadas ${analytics.apagados.reservas})`,
      );
    }
    if (profissional) {
      console.log(`[seed-demo] profissional demo: ${profissional.email.trim().toLowerCase()} (ligado ao Zé, senha atualizada)`);
    } else {
      console.log("[seed-demo] conta do profissional não criada (DEMO_STAFF_EMAIL e DEMO_STAFF_PASSWORD vazias)");
    }
    const { reservas, confirmadasNoNegocio: contagem } = relatorio;

    console.log(`[seed-demo] dono demo: ${email.trim().toLowerCase()} (senha atualizada)`);
    console.log(
      `[seed-demo] negócio: ${SLUG_PADRAO} (${relatorio.negocioId}) · equipe: ${EQUIPE.length} · serviços: ${SERVICOS.length} · linhas de expediente: ${relatorio.linhasDeExpediente}`,
    );
    console.log(
      `[seed-demo] reservas demo: apagadas=${reservas.apagadas} criadas=${reservas.criadas} puladas por conflito=${reservas.puladas}`,
    );
    console.log(
      `[seed-demo] reservas confirmadas no negócio: total=${contagem.total} (demo=${contagem.demo})`,
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

// Roda só como script (`tsx scripts/seed-demo.ts` ou o bundle dist/seed-demo.mjs), não ao ser importado pelo teste.
const executado = process.argv[1] ? path.basename(process.argv[1]) : "";
if (executado.startsWith("seed-demo")) {
  main().catch((err) => {
    console.error("[seed-demo] falha:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
