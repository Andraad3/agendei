/**
 * Consultas do painel "Desempenho" (E5). Tudo roda em `withOwner`: a RLS só deixa o dono ver os
 * eventos e as reservas do próprio negócio. A agregação é no SQL; as definições (o que é receita,
 * conversão, ticket e variação) estão em lib/analytics/metricas.ts.
 *
 * Duas definições de "reserva" convivem, cada uma com a sua data:
 *   - Reservas (cartões, funil, série diária): reservas CRIADAS no período (`created_at`), qualquer status.
 *   - Receita e profissionais: reservas com o ATENDIMENTO no período (`lower(period)`).
 *
 * A situação da receita no SQL repete a regra de lib/analytics/metricas.ts (situacaoDaReceita), e a
 * previsão (confirmadas dos próximos N dias, a partir de agora) repete estaNaPrevisao.
 * tests/db/desempenho.test.ts confere as duas com reservas de cada status.
 */
import { withOwner, type Sql, type Tx } from "@/lib/db/client";
import {
  diasDoIntervalo,
  instantesDoIntervalo,
  intervalosDoPeriodo,
  type IntervaloInstantes,
  type IntervalosDoPeriodo,
  type Periodo,
} from "@/lib/analytics/periodo";
import { taxaDeConversao, ticketMedio } from "@/lib/analytics/metricas";

export type Totais = {
  visitas: number;
  visitantes: number;
  reservas: number;
  conversao: number;
  receitaRealizada: number;
  qtdRealizadas: number;
  ticketMedio: number;
  receitaPerdida: number;
  qtdCancelamentos: number;
  qtdFaltas: number;
  escolheramServico: number;
  escolheramHorario: number;
};

export type LinhaDoServico = {
  id: string;
  nome: string;
  ativo: boolean;
  cliques: number;
  reservas: number;
  receitaRealizada: number;
};

export type LinhaDoProfissional = {
  id: string;
  nome: string;
  ativo: boolean;
  reservas: number;
  receitaRealizada: number;
  faltas: number;
};

export type Links = { whatsapp: number; instagram: number; mapa: number; compartilhar: number };

/** Um dia da série: visitantes distintos e reservas criadas nele (dia local do negócio). */
export type DiaDoDesempenho = { dia: string; visitantes: number; reservas: number };

/** Previsão: confirmadas que começam entre agora e agora + N dias (N = o período escolhido). */
export type Previsao = { receita: number; quantidade: number; dias: Periodo };

export type Desempenho = {
  periodo: Periodo;
  previsto: Previsao;
  intervalos: IntervalosDoPeriodo;
  atual: Totais;
  anterior: Totais;
  diario: DiaDoDesempenho[];
  servicos: LinhaDoServico[];
  profissionais: LinhaDoProfissional[];
  links: Links;
  /** Falso quando o período atual não tem visitas nem reservas: a tela mostra o estado vazio. */
  temDados: boolean;
};

type LinhaTotais = {
  visitas: number;
  visitantes: number;
  escolheram_servico: number;
  escolheram_horario: number;
  reservas: number;
  receita_realizada: string | number;
  qtd_realizadas: number;
  receita_perdida: string | number;
  qtd_cancelamentos: number;
  qtd_faltas: number;
};

/**
 * Eventos do período, com o dia local do negócio. `$tz` é o fuso do negócio (texto IANA).
 * Repetido em cada consulta: é um CTE curto e deixa cada query autocontida.
 */
const CTE_EVENTOS = `
  ev as (
    select e.kind, e.visitor_id, e.step,
           to_char(e.occurred_at at time zone $3::text, 'YYYY-MM-DD') as dia
      from public.analytics_events e
     where e.business_id = $1::uuid
       and e.occurred_at >= $2::timestamptz
       and e.occurred_at < $4::timestamptz
  )`;

/** Reservas com o atendimento no período, com a situação da receita (mesma regra de metricas.ts). */
const CTE_RECEITA = `
  rec as (
    select b.status::text as status,
           b.price_cents,
           case
             when b.status = 'completed' then 'realizada'
             when b.status = 'confirmed' and upper(b.period) <= now() then 'realizada'
             when b.status in ('cancelled', 'no_show') then 'perdida'
           end as situacao
      from public.bookings b
     where b.business_id = $1::uuid
       and lower(b.period) >= $2::timestamptz
       and lower(b.period) < $4::timestamptz
  )`;

/** Reservas criadas no período (qualquer status). */
const CTE_CRIADAS = `
  cri as (
    select b.id
      from public.bookings b
     where b.business_id = $1::uuid
       and b.created_at >= $2::timestamptz
       and b.created_at < $4::timestamptz
  )`;

/** Totais de um intervalo: visitas, visitantes (distintos por dia, somados), funil e receita. */
async function totaisDoIntervalo(tx: Tx, negocioId: string, fuso: string, intervalo: IntervaloInstantes): Promise<Totais> {
  const params = [negocioId, intervalo.inicio.toISOString(), fuso, intervalo.fim.toISOString()];
  const [linha] = await tx.unsafe<LinhaTotais[]>(
    `
    with ${CTE_EVENTOS}, ${CTE_RECEITA}, ${CTE_CRIADAS}
    select
      (select count(*)::int from ev where ev.kind = 'page_view') as visitas,
      (select count(*)::int from (select distinct dia, visitor_id from ev where kind = 'page_view') x) as visitantes,
      (select count(*)::int from (select distinct dia, visitor_id from ev where kind = 'service_click') x) as escolheram_servico,
      (select count(*)::int from (select distinct dia, visitor_id from ev where kind = 'step_view' and step = 'dados') x) as escolheram_horario,
      (select count(*)::int from cri) as reservas,
      (select coalesce(sum(price_cents) filter (where situacao = 'realizada'), 0)::bigint from rec) as receita_realizada,
      (select count(*)::int from rec where situacao = 'realizada') as qtd_realizadas,
      (select coalesce(sum(price_cents) filter (where situacao = 'perdida'), 0)::bigint from rec) as receita_perdida,
      (select count(*)::int from rec where status = 'cancelled') as qtd_cancelamentos,
      (select count(*)::int from rec where status = 'no_show') as qtd_faltas
    `,
    params,
  );

  const visitantes = linha.visitantes;
  const reservas = linha.reservas;
  const receitaRealizada = Number(linha.receita_realizada);
  return {
    visitas: linha.visitas,
    visitantes,
    reservas,
    conversao: taxaDeConversao(reservas, visitantes),
    receitaRealizada,
    qtdRealizadas: linha.qtd_realizadas,
    ticketMedio: ticketMedio(receitaRealizada, linha.qtd_realizadas),
    receitaPerdida: Number(linha.receita_perdida),
    qtdCancelamentos: linha.qtd_cancelamentos,
    qtdFaltas: linha.qtd_faltas,
    escolheramServico: linha.escolheram_servico,
    escolheramHorario: linha.escolheram_horario,
  };
}

/**
 * Previsão: confirmadas que começam depois de agora e até `limite` (agora + N dias). Não depende
 * do período comparado: é sempre o próximo intervalo, e não entra no comparativo.
 */
async function previsaoDosProximosDias(tx: Tx, negocioId: string, agora: Date, limite: Date, dias: Periodo): Promise<Previsao> {
  const [linha] = await tx.unsafe<{ quantidade: number; receita: string | number }[]>(
    `
    select count(*)::int as quantidade,
           coalesce(sum(b.price_cents), 0)::bigint as receita
      from public.bookings b
     where b.business_id = $1::uuid
       and b.status = 'confirmed'
       and lower(b.period) > $2::timestamptz
       and lower(b.period) <= $3::timestamptz
    `,
    [negocioId, agora.toISOString(), limite.toISOString()],
  );
  return { receita: Number(linha.receita), quantidade: linha.quantidade, dias };
}

/** Série diária do período atual: um item por dia local, inclusive os zerados. */
async function serieDiaria(
  tx: Tx,
  negocioId: string,
  fuso: string,
  intervalo: IntervaloInstantes,
  dias: string[],
): Promise<DiaDoDesempenho[]> {
  if (dias.length === 0) return [];
  const linhas = await tx.unsafe<{ dia: string; visitantes: number; visitas: number; reservas: number }[]>(
    `
    with ${CTE_EVENTOS},
    vis as (
      select dia,
             count(*) filter (where kind = 'page_view')::int as visitas,
             count(distinct visitor_id) filter (where kind = 'page_view')::int as visitantes
        from ev
       group by dia
    ),
    res as (
      select to_char(b.created_at at time zone $3::text, 'YYYY-MM-DD') as dia,
             count(*)::int as reservas
        from public.bookings b
       where b.business_id = $1::uuid
         and b.created_at >= $2::timestamptz
         and b.created_at < $4::timestamptz
       group by 1
    )
    select d.dia,
           coalesce(vis.visitantes, 0) as visitantes,
           coalesce(vis.visitas, 0) as visitas,
           coalesce(res.reservas, 0) as reservas
      from unnest($5::text[]) as d(dia)
      left join vis on vis.dia = d.dia
      left join res on res.dia = d.dia
     order by d.dia
    `,
    [negocioId, intervalo.inicio.toISOString(), fuso, intervalo.fim.toISOString(), dias],
  );
  return linhas.map((l) => ({ dia: l.dia, visitantes: l.visitantes, reservas: l.reservas }));
}

async function servicosDoPeriodo(tx: Tx, negocioId: string, intervalo: IntervaloInstantes): Promise<LinhaDoServico[]> {
  const params = [negocioId, intervalo.inicio.toISOString(), intervalo.fim.toISOString()];
  const linhas = await tx.unsafe<{ id: string; nome: string; ativo: boolean; cliques: number; reservas: number; receita: string | number }[]>(
    `
    with cliques as (
      select e.service_id, count(*)::int as n
        from public.analytics_events e
       where e.business_id = $1::uuid
         and e.kind = 'service_click'
         and e.occurred_at >= $2::timestamptz
         and e.occurred_at < $3::timestamptz
       group by e.service_id
    ),
    reservas as (
      select b.service_id, count(*)::int as n
        from public.bookings b
       where b.business_id = $1::uuid
         and b.created_at >= $2::timestamptz
         and b.created_at < $3::timestamptz
       group by b.service_id
    ),
    receita as (
      select b.service_id,
             coalesce(sum(b.price_cents) filter (
               where b.status = 'completed'
                  or (b.status = 'confirmed' and upper(b.period) <= now())
             ), 0)::bigint as valor
        from public.bookings b
       where b.business_id = $1::uuid
         and lower(b.period) >= $2::timestamptz
         and lower(b.period) < $3::timestamptz
       group by b.service_id
    )
    select sv.id::text as id, sv.name as nome, sv.active as ativo,
           coalesce(c.n, 0) as cliques,
           coalesce(r.n, 0) as reservas,
           coalesce(rc.valor, 0)::bigint as receita
      from public.services sv
      left join cliques c on c.service_id = sv.id
      left join reservas r on r.service_id = sv.id
      left join receita rc on rc.service_id = sv.id
     where sv.business_id = $1::uuid
       and (sv.active or coalesce(c.n, 0) + coalesce(r.n, 0) > 0)
     order by coalesce(rc.valor, 0) desc, sv.name, sv.id
    `,
    params,
  );
  return linhas.map((l) => ({
    id: l.id,
    nome: l.nome,
    ativo: l.ativo,
    cliques: l.cliques,
    reservas: l.reservas,
    receitaRealizada: Number(l.receita),
  }));
}

async function profissionaisDoPeriodo(tx: Tx, negocioId: string, intervalo: IntervaloInstantes): Promise<LinhaDoProfissional[]> {
  const params = [negocioId, intervalo.inicio.toISOString(), intervalo.fim.toISOString()];
  const linhas = await tx.unsafe<{ id: string; nome: string; ativo: boolean; reservas: number; receita: string | number; faltas: number }[]>(
    `
    select st.id::text as id, st.name as nome, st.active as ativo,
           count(b.id) filter (where b.status <> 'cancelled')::int as reservas,
           coalesce(sum(b.price_cents) filter (
             where b.status = 'completed'
                or (b.status = 'confirmed' and upper(b.period) <= now())
           ), 0)::bigint as receita,
           count(b.id) filter (where b.status = 'no_show')::int as faltas
      from public.staff st
      left join public.bookings b
        on b.staff_id = st.id
       and b.business_id = $1::uuid
       and lower(b.period) >= $2::timestamptz
       and lower(b.period) < $3::timestamptz
     where st.business_id = $1::uuid
     group by st.id, st.name, st.active
    having st.active or count(b.id) > 0
     order by st.name, st.id
    `,
    params,
  );
  return linhas.map((l) => ({
    id: l.id,
    nome: l.nome,
    ativo: l.ativo,
    reservas: l.reservas,
    receitaRealizada: Number(l.receita),
    faltas: l.faltas,
  }));
}

async function linksDoPeriodo(tx: Tx, negocioId: string, intervalo: IntervaloInstantes): Promise<Links> {
  const linhas = await tx.unsafe<{ kind: string; n: number }[]>(
    `
    select e.kind, count(*)::int as n
      from public.analytics_events e
     where e.business_id = $1::uuid
       and e.kind in ('whatsapp_click', 'instagram_click', 'map_click', 'share_click')
       and e.occurred_at >= $2::timestamptz
       and e.occurred_at < $3::timestamptz
     group by e.kind
    `,
    [negocioId, intervalo.inicio.toISOString(), intervalo.fim.toISOString()],
  );
  const contar = (tipo: string) => linhas.find((l) => l.kind === tipo)?.n ?? 0;
  return {
    whatsapp: contar("whatsapp_click"),
    instagram: contar("instagram_click"),
    mapa: contar("map_click"),
    compartilhar: contar("share_click"),
  };
}

/**
 * Painel de desempenho do negócio do dono. `hoje` é a data local do negócio ("YYYY-MM-DD") e
 * `fuso` o fuso dele. O período é de `periodo` dias inteiros, incluindo hoje.
 */
export async function buscarDesempenho(
  userId: string,
  negocio: { id: string; timezone: string },
  hoje: string,
  periodo: Periodo,
  sql?: Sql,
  agora: Date = new Date(),
): Promise<Desempenho> {
  const limite = new Date(agora.getTime() + periodo * 24 * 60 * 60 * 1000);
  const intervalos = intervalosDoPeriodo(hoje, periodo);
  const atualI = instantesDoIntervalo(intervalos.atual, negocio.timezone);
  const anteriorI = instantesDoIntervalo(intervalos.anterior, negocio.timezone);
  const dias = diasDoIntervalo(intervalos.atual);

  return withOwner(
    userId,
    async (tx) => {
      const atual = await totaisDoIntervalo(tx, negocio.id, negocio.timezone, atualI);
      const anterior = await totaisDoIntervalo(tx, negocio.id, negocio.timezone, anteriorI);
      const diario = await serieDiaria(tx, negocio.id, negocio.timezone, atualI, dias);
      const servicos = await servicosDoPeriodo(tx, negocio.id, atualI);
      const profissionais = await profissionaisDoPeriodo(tx, negocio.id, atualI);
      const links = await linksDoPeriodo(tx, negocio.id, atualI);
      const previsto = await previsaoDosProximosDias(tx, negocio.id, agora, limite, periodo);
      return {
        periodo,
        previsto,
        intervalos,
        atual,
        anterior,
        diario,
        servicos,
        profissionais,
        links,
        temDados: atual.visitas > 0 || atual.reservas > 0,
      };
    },
    sql,
  );
}
