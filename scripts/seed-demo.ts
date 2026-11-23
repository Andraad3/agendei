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
 *   2. Negócio `navalha-do-odair` (Navalha do Odair, barbearia fictícia, America/Sao_Paulo), com
 *      3 profissionais (cada um com expediente e almoço próprios), 4 serviços e os vínculos.
 *      Se o dono já tem o negócio com o slug antigo (`barbearia-do-ze`), ele é renomeado, sem
 *      duplicar nada.
 *   2b. Conta do profissional (só com DEMO_STAFF_EMAIL e DEMO_STAFF_PASSWORD definidas): liga o
 *      Odair a essa conta, para entrar em /profissional. Sem as duas variáveis, nenhuma conta com
 *      senha conhecida é criada em produção.
 *   3. Agenda: reservas de hoje e da semana atual (de segunda a sábado) e da semana seguinte,
 *      relativas à data em que o seed roda. Antes de criar, apaga só as reservas demo (cliente com
 *      e-mail @demo.example.test, ou dos domínios antigos) e os jobs delas. Reservas reais nunca
 *      são tocadas. Os quatro status aparecem: concluídas, faltas, canceladas e confirmadas.
 *
 *   4. Imagens (SEED_DEMO_PHOTOS=1): logo, foto de cada profissional, capa de cada serviço e
 *      banner de fundo, desenhadas em SVG (scripts/demo/arte.ts) e convertidas pelo pipeline de
 *      imagens do app. Nada é baixado da internet.
 *
 *   5. Desempenho (SEED_DEMO_ANALYTICS=1): 90 dias de eventos sintéticos (visitas, cliques, passos
 *      da reserva) com curva semanal, e reservas passadas concluídas, faltas e canceladas.
 *      Idempotente: apaga só o que ele mesmo gerou (ver seedAnalyticsDemo).
 *
 * Variáveis: DATABASE_ADMIN_URL, DEMO_OWNER_EMAIL, DEMO_OWNER_PASSWORD (e, opcionais,
 * DEMO_STAFF_EMAIL, DEMO_STAFF_PASSWORD, SEED_DEMO_PHOTOS, SEED_DEMO_ANALYTICS).
 */
import { existsSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import sharp from "sharp";
import { hashPassword } from "../lib/auth/password";
import { processarBanner, processarFotoDeGaleria, processarFotoDePerfil } from "../lib/imagens/processar";
import { chaveDaFotoDoNegocio, chaveDaFotoDoProfissional, chaveDaFotoDoServico, chaveDoBanner } from "../lib/storage/chave";
import { obterArmazenamento } from "../lib/storage";
import type { Armazenamento } from "../lib/storage/tipos";
import { svgAvatar, svgBanner, svgCapaDoServico, svgLogo, type CapaServico } from "./demo/arte";
import {
  diaDaSemana,
  diaLocal,
  geradorDeNumeros,
  instanteLocal,
  janelaDaSemana,
  planejarAgendaDemo,
  somarDias,
  type PessoaAgenda,
} from "./demo/agenda";

const SLUG_PADRAO = "navalha-do-odair";
/** Slug do seed anterior (barbearia do Zé). Se o dono demo ainda tem esse negócio, ele é renomeado. */
const SLUGS_ANTIGOS = ["barbearia-do-ze"] as const;
const NOME_NEGOCIO = "Navalha do Odair";
const FUSO = "America/Sao_Paulo";
/** Clientes fictícios das reservas demo. Domínio de teste, nunca de visitante real. */
const DOMINIO_CLIENTES_DEMO = "demo.example.test";
/** Domínios usados por versões anteriores do seed: as reservas deles também são apagadas. */
const DOMINIO_CLIENTES_ANTIGO = "demo.agendei.app";
const MIN_AVISO = 60;
const BUFFER = 10;
const CANCELAMENTO = 120;
const SEMENTE_AGENDA = 20261123;
const PERFIL_PUBLICO = {
  bio: "Corte na régua, barba na toalha quente e café passado na hora.",
  whatsapp: "5511900000000",
  instagram: "navalha.do.odair.demo",
  address: "Rua das Tipuanas, 412 - Vila Aurora, São Paulo, SP",
  // Laranja é o tema mais próximo do vermelho do protótipo Bilhete entre os 6 temas de negócio.
  accentColor: "orange",
} as const;

/** Minutos desde a meia-noite a partir de "HH:MM". */
function minutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

/** Dias da semana (0 = domingo). Barbearia fecha aos domingos. */
const SEG_A_SAB: readonly number[] = [1, 2, 3, 4, 5, 6];
const TER_A_SAB: readonly number[] = [2, 3, 4, 5, 6];

/**
 * Equipe e expediente. Cada profissional tem o próprio almoço: Odair 12h–13h, Caíque 13h30–14h30,
 * Renan 12h30–13h30. Os blocos são o expediente; o espaço entre eles é o almoço.
 */
export const EQUIPE = [
  {
    nome: "Odair",
    email: "odair@demo.example.test",
    dias: SEG_A_SAB,
    blocos: [["09:00", "12:00"], ["13:00", "18:00"]],
    servicos: ["Corte e barba", "Corte na tesoura", "Barba com toalha quente", "Acerto do pezinho"],
  },
  {
    nome: "Caíque",
    email: "caique@demo.example.test",
    dias: TER_A_SAB,
    blocos: [["10:00", "13:30"], ["14:30", "20:00"]],
    servicos: ["Corte e barba", "Corte na tesoura", "Acerto do pezinho"],
  },
  {
    nome: "Renan",
    email: "renan@demo.example.test",
    dias: SEG_A_SAB,
    blocos: [["08:30", "12:30"], ["13:30", "17:30"]],
    servicos: ["Corte e barba", "Barba com toalha quente", "Acerto do pezinho"],
  },
] as const;

/** Serviços do protótipo Bilhete: nome, duração em minutos e preço em centavos. */
export const SERVICOS = [
  { nome: "Corte e barba", duracao: 70, precoCentavos: 8500 },
  { nome: "Corte na tesoura", duracao: 45, precoCentavos: 5500 },
  { nome: "Barba com toalha quente", duracao: 30, precoCentavos: 4000 },
  { nome: "Acerto do pezinho", duracao: 15, precoCentavos: 2000 },
] as const;

/** Capa de cada serviço: arte SVG (scripts/demo/arte.ts) e texto alternativo. */
const CAPAS_DEMO: Record<string, { capa: CapaServico; alt: string }> = {
  "Corte e barba": { capa: "corte-e-barba", alt: "Tesoura e navalha cruzadas sobre fundo laranja" },
  "Corte na tesoura": { capa: "corte-na-tesoura", alt: "Tesoura grande sobre fundo amarelo" },
  "Barba com toalha quente": { capa: "barba-toalha-quente", alt: "Toalha quente dobrada, com vapor saindo" },
  "Acerto do pezinho": { capa: "acerto-pezinho", alt: "Aparador de acabamento sobre fundo escuro" },
};

/** Ícone da foto de perfil de cada profissional (sem rostos). */
const AVATARES_DEMO: Record<string, "navalha" | "tesoura" | "aparador"> = {
  Odair: "navalha",
  Caíque: "tesoura",
  Renan: "aparador",
};

/** Clientes fictícios e variados (nomes comuns, sem pessoas reais). Usuário vira a parte antes do @. */
const CLIENTES_DEMO = [
  { nome: "Rafael Mendes", usuario: "rafael" },
  { nome: "Thiago Albuquerque", usuario: "thiago" },
  { nome: "Camila Ribeiro", usuario: "camila" },
  { nome: "André Nogueira", usuario: "andre" },
  { nome: "Felipe Duarte", usuario: "felipe" },
  { nome: "Beatriz Gomes", usuario: "beatriz" },
  { nome: "Gustavo Prado", usuario: "gustavo" },
  { nome: "Henrique Lima", usuario: "henrique" },
  { nome: "Larissa Ferreira", usuario: "larissa" },
  { nome: "Leandro Faria", usuario: "leandro" },
  { nome: "Mateus Teixeira", usuario: "mateus" },
  { nome: "Bruno Cardoso", usuario: "bruno" },
  { nome: "Diego Ramos", usuario: "diego" },
  { nome: "Vinícius Melo", usuario: "vinicius" },
  { nome: "Caio Batista", usuario: "caio" },
  { nome: "Júlio Sampaio", usuario: "julio" },
  { nome: "Renato Correia", usuario: "renato" },
  { nome: "Samuel Pires", usuario: "samuel" },
  { nome: "Otávio Figueiredo", usuario: "otavio" },
  { nome: "Eduardo Vieira", usuario: "eduardo" },
  { nome: "Murilo Azevedo", usuario: "murilo" },
  { nome: "Igor Campos", usuario: "igor" },
  { nome: "Gabriel Nunes", usuario: "gabriel" },
  { nome: "Wesley Tavares", usuario: "wesley" },
] as const;

export type OpcoesSeed = {
  email: string;
  senha: string;
  /** Slug do negócio demo. Padrão: navalha-do-odair. Os testes usam um slug próprio. */
  slug?: string;
  /** Conta do profissional demo (liga o Odair a ela). Sem isto, o Odair fica sem conta. */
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

/** Liga o Odair (primeiro profissional da demo) à conta do profissional, e tira a conta de qualquer outro profissional. */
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
  const outros = await tx<{ id: string; slug: string }[]>`
    select id, slug from public.businesses where owner_id = ${donoId}::uuid and slug <> ${slug}`;
  if (outros.length > 0) {
    const [antigo] = outros;
    // Negócio do seed anterior do mesmo dono: renomeia (preserva reservas, analytics e fotos).
    if (outros.length === 1 && (SLUGS_ANTIGOS as readonly string[]).includes(antigo.slug)) {
      await tx`update public.businesses set slug = ${slug} where id = ${antigo.id}::uuid`;
    } else {
      throw new Error(
        `o dono demo já tem outro negócio ("${antigo.slug}"); um dono tem um negócio no MVP`,
      );
    }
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
      cancel_notice_minutes = excluded.cancel_notice_minutes,
      bio = excluded.bio,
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
  // Quem saiu da demo (ex.: o Zé e o Carlos do seed anterior) fica inativo e sem conta. Não é
  // apagado: pode ter reservas, e a FK de reserva não tem cascade.
  await tx`
    update public.staff set active = false, user_id = null
     where business_id = ${negocioId}::uuid and name <> all(${EQUIPE.map((p) => p.nome)}::text[])`;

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
  await tx`
    update public.services set active = false
     where business_id = ${negocioId}::uuid and name <> all(${SERVICOS.map((s) => s.nome)}::text[])`;

  // Vínculos e expediente: refeitos do zero (não há FK de reserva para eles).
  for (const pessoa of EQUIPE) {
    await tx`delete from public.staff_services where staff_id = ${staff[pessoa.nome]}::uuid`;
    for (const nome of pessoa.servicos) {
      await tx`
        insert into public.staff_services (staff_id, service_id)
        values (${staff[pessoa.nome]}::uuid, ${servicos[nome]}::uuid)
        on conflict do nothing`;
    }
    await tx`delete from public.working_hours where staff_id = ${staff[pessoa.nome]}::uuid`;
    for (const dia of pessoa.dias) {
      for (const [inicio, fim] of pessoa.blocos) {
        await tx`
          insert into public.working_hours (staff_id, weekday, start_time, end_time)
          values (${staff[pessoa.nome]}::uuid, ${dia}, ${inicio}::time, ${fim}::time)`;
      }
    }
  }

  return { staff, servicos };
}

/** Cliente dos e-mails das reservas demo (inclui os domínios antigos, para a limpeza). */
const FILTROS_RESERVAS_DEMO = [`%@${DOMINIO_CLIENTES_DEMO}`, `%@${DOMINIO_CLIENTES_ANTIGO}`];

async function recriarReservasDemo(
  tx: postgres.ISql,
  negocioId: string,
  ids: { staff: Record<string, string>; servicos: Record<string, string> },
  agora: Date,
): Promise<RelatorioSeed["reservas"]> {
  // Jobs primeiro (a fila não tem FK para bookings), depois as reservas demo.
  await tx`
    delete from public.jobs
     where payload->>'booking_id' in (
       select id::text from public.bookings
        where business_id = ${negocioId}::uuid and customer_email like any(${FILTROS_RESERVAS_DEMO}::text[]))`;
  const [{ apagadas }] = await tx<{ apagadas: number }[]>`
    with removidas as (
      delete from public.bookings
       where business_id = ${negocioId}::uuid and customer_email like any(${FILTROS_RESERVAS_DEMO}::text[])
       returning 1
    )
    select count(*)::int as apagadas from removidas`;

  const planos = planejarAgendaDemo({
    dias: janelaDaSemana(diaLocal(agora)),
    agora,
    equipe: EQUIPE.map((p): PessoaAgenda => ({
      nome: p.nome,
      dias: p.dias,
      blocos: p.blocos.map(([inicio, fim]) => [minutos(inicio), minutos(fim)] as const),
      servicos: p.servicos,
    })),
    servicos: SERVICOS,
    intervalo: BUFFER,
    semente: SEMENTE_AGENDA,
  });

  let criadas = 0;
  let puladas = 0;
  for (const plano of planos) {
    const cliente = CLIENTES_DEMO[plano.cliente % CLIENTES_DEMO.length];
    const numero = String(plano.cliente + 1).padStart(6, "0");
    // Só reserva confirmada ocupa a agenda: as demais entram sem checar sobreposição.
    const inseridas = await tx<{ id: string }[]>`
      with novo as (
        select tstzrange(${plano.inicio}::timestamptz, ${plano.fim}::timestamptz, '[)') as periodo
      )
      insert into public.bookings
        (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period, status, created_at)
      select ${negocioId}::uuid,
             ${ids.staff[plano.pessoa]}::uuid,
             ${ids.servicos[plano.servico]}::uuid,
             ${cliente.nome},
             ${`${cliente.usuario}@${DOMINIO_CLIENTES_DEMO}`},
             ${`+5511900${numero}`},
             novo.periodo,
             ${plano.status}::public.booking_status,
             ${plano.criadaEm}::timestamptz
        from novo
       where ${plano.status !== "confirmed"} or not exists (
         select 1 from public.bookings b
          where b.staff_id = ${ids.staff[plano.pessoa]}::uuid
            and b.status = 'confirmed'
            and b.period && tstzrange(
                  lower(novo.periodo) - make_interval(mins => ${BUFFER}::int),
                  upper(novo.periodo) + make_interval(mins => ${BUFFER}::int),
                  '[)'))
      returning id`;

    if (inseridas.length > 0) criadas += 1;
    else puladas += 1;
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
  const agora = new Date();

  return sql.begin(async (tx) => {
    const donoId = await garantirDono(tx, email, opcoes.senha);
    const negocioId = await garantirNegocio(tx, donoId, slug);
    const ids = await garantirEquipeEServicos(tx, negocioId);
    if (opcoes.profissional) {
      const contaId = await garantirContaDoProfissional(tx, opcoes.profissional.email.trim().toLowerCase(), opcoes.profissional.senha);
      await ligarProfissionalDemo(tx, negocioId, ids.staff["Odair"], contaId, opcoes.profissional.email.trim().toLowerCase());
    } else {
      // Sem conta configurada, o Odair não fica ligado a conta nenhuma (nem a uma de execução anterior).
      await tx`update public.staff set user_id = null where business_id = ${negocioId}::uuid and name = 'Odair'`;
    }
    const reservas = await recriarReservasDemo(tx, negocioId, ids, agora);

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

/* ---------------------------------------------------------------------------------------------
 * Imagens (SEED_DEMO_PHOTOS=1). Cada arte é SVG (scripts/demo/arte.ts), convertida para PNG pelo
 * sharp e reprocessada pelo pipeline do app (WebP, sem metadados). Idempotente: o que já existe
 * não é trocado, exceto as capas da demo antiga (texto alternativo "Exemplo: ..."), que saem.
 * ------------------------------------------------------------------------------------------- */

/** Rasteriza um SVG para PNG (formato que o pipeline de imagens aceita). */
async function pngDoSvg(svg: string): Promise<Uint8Array> {
  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}

/** Logo do negócio (foto de perfil do negócio), 512×512. */
export async function seedLogoDemo(
  sql: postgres.Sql,
  negocioId: string,
  armazenamento: Armazenamento,
): Promise<{ criado: boolean }> {
  const [atual] = await sql<{ photo_key: string | null }[]>`
    select photo_key from public.businesses where id = ${negocioId}::uuid`;
  if (atual?.photo_key) return { criado: false };

  const foto = await processarFotoDePerfil(await pngDoSvg(svgLogo()));
  const chave = chaveDaFotoDoNegocio(negocioId);
  await armazenamento.put(chave, foto, "image/webp");
  await sql`update public.businesses set photo_key = ${chave} where id = ${negocioId}::uuid`;
  return { criado: true };
}

/** Foto de perfil de cada profissional da equipe demo (ícone, sem rosto), 512×512. */
export async function seedAvataresDemo(
  sql: postgres.Sql,
  negocioId: string,
  armazenamento: Armazenamento,
): Promise<{ criados: number }> {
  let criados = 0;
  for (const pessoa of EQUIPE) {
    const [linha] = await sql<{ id: string; photo_key: string | null }[]>`
      select id, photo_key from public.staff
       where business_id = ${negocioId}::uuid and name = ${pessoa.nome} and active
       order by created_at limit 1`;
    if (!linha || linha.photo_key) continue;

    const foto = await processarFotoDePerfil(await pngDoSvg(svgAvatar(AVATARES_DEMO[pessoa.nome])));
    const chave = chaveDaFotoDoProfissional(negocioId, linha.id);
    await armazenamento.put(chave, foto, "image/webp");
    await sql`update public.staff set photo_key = ${chave} where id = ${linha.id}::uuid`;
    criados += 1;
  }
  return { criados };
}

/** Uma capa (galeria, 1600 px no lado maior) por serviço da demo. */
export async function seedFotosDemo(
  sql: postgres.Sql,
  negocioId: string,
  armazenamento: Armazenamento,
): Promise<{ criadas: number; jaTinham: number }> {
  // Capas da demo antiga saem: o seed as recria com a arte nova. Apagar a linha dispara o job que
  // remove o arquivo do armazenamento.
  await sql`delete from public.service_photos where business_id = ${negocioId}::uuid and alt like 'Exemplo: %'`;

  const servicos = await sql<{ id: string; name: string }[]>`
    select id, name from public.services
     where business_id = ${negocioId}::uuid and name = any(${Object.keys(CAPAS_DEMO)}::text[])
     order by created_at, name`;

  let criadas = 0;
  let jaTinham = 0;
  for (const servico of servicos) {
    const [{ total }] = await sql<{ total: number }[]>`
      select count(*)::int as total from public.service_photos where service_id = ${servico.id}::uuid`;
    if (total > 0) {
      jaTinham += 1;
      continue;
    }

    const capa = CAPAS_DEMO[servico.name];
    const foto = await processarFotoDeGaleria(await pngDoSvg(svgCapaDoServico(capa.capa)));
    const chave = chaveDaFotoDoServico(negocioId, servico.id);
    await armazenamento.put(chave, foto.buffer, "image/webp");
    await sql`
      insert into public.service_photos (business_id, service_id, key, alt, position, width, height)
      values (${negocioId}::uuid, ${servico.id}::uuid, ${chave}, ${capa.alt}, 0, ${foto.width}, ${foto.height})`;
    criadas += 1;
  }
  return { criadas, jaTinham };
}

/** Banner de fundo da página pública (1600×900 de arte, até 2000 px), com a cor média. */
export async function seedBannerDemo(
  sql: postgres.Sql,
  negocioId: string,
  armazenamento: Armazenamento,
): Promise<{ criado: boolean }> {
  const [atual] = await sql<{ banner_key: string | null }[]>`
    select banner_key from public.businesses where id = ${negocioId}::uuid`;
  if (atual?.banner_key) return { criado: false };

  const banner = await processarBanner(await pngDoSvg(svgBanner()));
  const chave = chaveDoBanner(negocioId);
  await armazenamento.put(chave, banner.buffer, "image/webp");
  await sql`
    update public.businesses set banner_key = ${chave}, banner_tint = ${banner.tint}
     where id = ${negocioId}::uuid`;
  return { criado: true };
}

/** Todas as imagens da demo, na ordem de dependência (o negócio já existe). */
export async function seedImagensDemo(
  sql: postgres.Sql,
  negocioId: string,
  armazenamento: Armazenamento,
): Promise<{ logo: boolean; avatares: number; capas: { criadas: number; jaTinham: number }; banner: boolean }> {
  const logo = await seedLogoDemo(sql, negocioId, armazenamento);
  const avatares = await seedAvataresDemo(sql, negocioId, armazenamento);
  const capas = await seedFotosDemo(sql, negocioId, armazenamento);
  const banner = await seedBannerDemo(sql, negocioId, armazenamento);
  return { logo: logo.criado, avatares: avatares.criados, capas, banner: banner.criado };
}

/* ---------------------------------------------------------------------------------------------
 * Desempenho (E5): dados sintéticos para a demo do painel.
 *
 * Marcação (para o seed poder apagar só o que gerou, sem tocar em dados reais):
 *   - visitor_id dos eventos começa com PREFIXO_VISITANTE_DEMO (12 hex fixos);
 *   - reservas passadas têm e-mail @historico.demo.example.test (as da agenda usam
 *     @demo.example.test, e o seed não apaga estas).
 * Os números saem de um gerador com semente fixa: rodar de novo gera o mesmo histórico.
 * ------------------------------------------------------------------------------------------- */

const PREFIXO_VISITANTE_DEMO = "5e6d0de00000";
const DOMINIO_HISTORICO_DEMO = "historico.demo.example.test";
const DOMINIO_HISTORICO_ANTIGO = "historico.demo.agendei.app";
const DIAS_DE_HISTORICO = 90;
const SEMENTE_ANALYTICS = 20261117;
/** Visitantes por dia antes da curva semanal e da tendência de crescimento. */
const VISITANTES_BASE_POR_DIA = 22;
/** Fator por dia da semana (0 = domingo): sábado e sexta são os mais movimentados. */
const CURVA_SEMANAL = [0.7, 0.6, 0.8, 0.9, 1.0, 1.3, 1.6] as const;

/** Identificador de visitante no formato do app (32 hex), com o prefixo que marca a demo. */
function visitanteSintetico(sorteio: () => number): string {
  let sufixo = "";
  for (let i = 0; i < 32 - PREFIXO_VISITANTE_DEMO.length; i += 1) {
    sufixo += Math.floor(sorteio() * 16).toString(16);
  }
  return PREFIXO_VISITANTE_DEMO + sufixo;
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
         where business_id = ${negocioId}::uuid and customer_email like any(${[`%@${DOMINIO_HISTORICO_DEMO}`, `%@${DOMINIO_HISTORICO_ANTIGO}`]}::text[])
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
    const data = somarDias(hoje, -dia);
    const diaDaSemanaDoDia = diaDaSemana(data);
    // Tendência de crescimento ao longo dos 90 dias, com a curva semanal por cima.
    const crescimento = 0.7 + 0.6 * ((DIAS_DE_HISTORICO - 1 - dia) / (DIAS_DE_HISTORICO - 1));
    const visitantes = Math.round(VISITANTES_BASE_POR_DIA * CURVA_SEMANAL[diaDaSemanaDoDia] * crescimento * (0.8 + 0.4 * sorteio()));

    for (let v = 0; v < visitantes; v += 1) {
      const visitor = visitanteSintetico(sorteio);
      // Horário de visita: mais concentrado no fim da tarde (18h-20h), com algum movimento de manhã.
      const hora = sorteio() < 0.5 ? 18 + Math.floor(sorteio() * 3) : 9 + Math.floor(sorteio() * 10);
      const minuto = Math.floor(sorteio() * 60);
      const inicio = instanteLocal(data, hora * 60 + minuto);
      const em = (minutosDepois: number) => new Date(inicio.getTime() + minutosDepois * 60_000);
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

/**
 * Reservas passadas (últimos 89 dias, sem domingo), com concluídas, faltas e canceladas. Cada
 * profissional só atende no próprio expediente (com o almoço de cada um) e só os serviços que faz.
 */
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
  const primeiroDia = somarDias(hoje, -(DIAS_DE_HISTORICO - 1));
  const inicioDoHistorico = instanteLocal(primeiroDia, 0);
  for (let dia = DIAS_DE_HISTORICO - 1; dia >= 1; dia -= 1) {
    const data = somarDias(hoje, -dia);
    const diaSemana = diaDaSemana(data);
    if (diaSemana === 0) continue;
    for (const hora of [9, 11, 14, 16]) {
      if (sorteio() < 0.35) continue;
      const candidatos = equipe.filter((p) => EQUIPE.find((e) => e.nome === p.name)?.dias.includes(diaSemana));
      if (candidatos.length === 0) continue;
      const pessoa = candidatos[Math.floor(sorteio() * candidatos.length)];
      const cfg = EQUIPE.find((e) => e.nome === pessoa.name)!;
      const disponiveis = servicos.filter((s) => (cfg.servicos as readonly string[]).includes(s.name));
      const servico = disponiveis[Math.floor(sorteio() * disponiveis.length)];
      const minutosDoServico = duracao.get(servico.id) ?? 30;
      // O atendimento tem de caber num bloco de trabalho (sem atravessar o almoço).
      const inicioMin = hora * 60;
      const cabe = cfg.blocos.some(([i, f]) => inicioMin >= minutos(i) && inicioMin + minutosDoServico <= minutos(f));
      if (!cabe) continue;
      const chave = `${pessoa.id}|${data}|${hora}`;
      if (ocupado.has(chave)) continue;
      ocupado.add(chave);
      const sorte = sorteio();
      const status = sorte < 0.72 ? "completed" : sorte < 0.84 ? "no_show" : "cancelled";
      const usuario = CLIENTES_DEMO[cliente % CLIENTES_DEMO.length];
      cliente += 1;
      const inicio = instanteLocal(data, inicioMin);
      const fim = new Date(inicio.getTime() + minutosDoServico * 60_000);
      reservas.push({
        staffId: pessoa.id,
        serviceId: servico.id,
        nome: usuario.nome,
        email: `${usuario.usuario}@${DOMINIO_HISTORICO_DEMO}`,
        telefone: `+5511901${String(cliente).padStart(6, "0")}`,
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

  // Conta do profissional: só se as duas variáveis existirem (senão o Odair fica sem conta).
  const profissional =
    process.env.DEMO_STAFF_EMAIL && process.env.DEMO_STAFF_PASSWORD
      ? { email: process.env.DEMO_STAFF_EMAIL, senha: process.env.DEMO_STAFF_PASSWORD }
      : undefined;

  const sql = postgres(adminUrl, { max: 1, onnotice: () => {} });
  try {
    const relatorio = await seedDemo(sql, { email, senha, profissional });
    // Imagens (logo, fotos da equipe, capas e banner): desligadas por padrão. Gera arquivos locais, sem baixar nada.
    if (process.env.SEED_DEMO_PHOTOS === "1") {
      const imagens = await seedImagensDemo(sql, relatorio.negocioId, obterArmazenamento());
      console.log(
        `[seed-demo] imagens: logo=${imagens.logo ? "criada" : "já existia"} · fotos da equipe criadas=${imagens.avatares} · capas criadas=${imagens.capas.criadas} (serviços já com capa=${imagens.capas.jaTinham}) · banner=${imagens.banner ? "criado" : "já existia"}`,
      );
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
      console.log(`[seed-demo] profissional demo: ${profissional.email.trim().toLowerCase()} (ligado ao Odair, senha atualizada)`);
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
