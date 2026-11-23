/**
 * Planejamento da agenda da demonstração: histórico e futuro numa única série. Funções puras (sem
 * banco, sem relógio implícito): o seed recebe `agora` e devolve cada reserva com horário, status e
 * `created_at` já decididos.
 *
 * Fuso fixo: America/Sao_Paulo, UTC-3 desde 2019 (sem horário de verão). Os horários do expediente
 * são minutos desde a meia-noite local.
 */

/** Gerador pseudoaleatório determinístico (mulberry32): mesma semente, mesma sequência. */
export function geradorDeNumeros(semente: number): () => number {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MINUTO_MS = 60_000;
const HORA_MS = 60 * MINUTO_MS;

/** Dias de atendimento antes de hoje, e de agenda futura depois de hoje, que a demo preenche. */
export const DIAS_DE_HISTORICO = 120;
export const DIAS_DE_AGENDA_FUTURA = 12;
/** Antecedência máxima de uma reserva (criada até 30 dias antes do atendimento). */
export const ANTECEDENCIA_MAXIMA = 30;
/** Janela do painel de desempenho: as reservas criadas nos últimos 90 dias (hoje incluso). */
const JANELA_DO_DESEMPENHO = 89;

/** Meia-noite local (SP) é 03:00 UTC. `minutosDoDia` pode passar de 1439: o Date.UTC normaliza. */
export function instanteLocal(dia: string, minutosDoDia: number): Date {
  const [ano, mes, diaDoMes] = dia.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, diaDoMes, 3, minutosDoDia));
}

/** Soma dias a uma data local "AAAA-MM-DD" (negativo volta no tempo). */
export function somarDias(dia: string, dias: number): string {
  const [ano, mes, diaDoMes] = dia.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, diaDoMes + dias)).toISOString().slice(0, 10);
}

/** Dia da semana de uma data local: 0 = domingo ... 6 = sábado (igual ao Postgres `extract(dow)`). */
export function diaDaSemana(dia: string): number {
  const [ano, mes, diaDoMes] = dia.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, diaDoMes, 12)).getUTCDay();
}

/** Data local de um instante, em SP. */
export function diaLocal(instante: Date): string {
  return new Date(instante.getTime() - 3 * HORA_MS).toISOString().slice(0, 10);
}

/** Dias abertos (sem domingo) da janela de `hoje`: do histórico até a agenda futura. */
export function diasDaAgenda(hoje: string): string[] {
  const dias: string[] = [];
  for (let n = -DIAS_DE_HISTORICO; n <= DIAS_DE_AGENDA_FUTURA; n += 1) {
    const dia = somarDias(hoje, n);
    if (diaDaSemana(dia) !== 0) dias.push(dia);
  }
  return dias;
}

/**
 * Dias da semana atual e da seguinte (segunda ao sábado), a partir de `hoje`. Num domingo, a semana
 * atual é a que acabou de fechar: a demo sempre mostra semana com reservas.
 */
export function janelaDaSemana(hoje: string): string[] {
  const aoDomingo = diaDaSemana(hoje);
  const segunda = somarDias(hoje, aoDomingo === 0 ? -6 : 1 - aoDomingo);
  const dias: string[] = [];
  for (let n = 0; n <= 12; n += 1) {
    const dia = somarDias(segunda, n);
    if (diaDaSemana(dia) !== 0) dias.push(dia);
  }
  return dias;
}

export type StatusReservaDemo = "confirmed" | "completed" | "no_show" | "cancelled";

export type PessoaAgenda = {
  nome: string;
  /** Dias da semana em que trabalha (0 = domingo). */
  dias: readonly number[];
  /** Blocos de trabalho em minutos desde a meia-noite local. Mais de um bloco = há almoço no meio. */
  blocos: readonly (readonly [number, number])[];
  /** Nomes dos serviços que faz. */
  servicos: readonly string[];
};

export type ServicoAgenda = { nome: string; duracao: number };

export type EntradaAgendaDemo = {
  /** Data local de hoje, "AAAA-MM-DD". A série vai de `DIAS_DE_HISTORICO` antes até `DIAS_DE_AGENDA_FUTURA` depois. */
  hoje: string;
  agora: Date;
  equipe: readonly PessoaAgenda[];
  servicos: readonly ServicoAgenda[];
  /** Intervalo entre atendimentos do mesmo profissional (igual ao buffer do negócio). */
  intervalo: number;
  semente: number;
};

export type ReservaPlanejada = {
  pessoa: string;
  servico: string;
  inicio: Date;
  fim: Date;
  status: StatusReservaDemo;
  criadaEm: Date;
  /** Índice do cliente fictício (o seed escolhe o nome a partir dele). */
  cliente: number;
};

/** Reservas por dia de atendimento: dia comum 5 a 7, sábado 7 a 9 (o total do dia, não por profissional). */
function metaDoDia(dia: string, sorteio: () => number): number {
  return diaDaSemana(dia) === 6 ? 7 + Math.floor(sorteio() * 3) : 5 + Math.floor(sorteio() * 3);
}

/**
 * Reservas da demonstração, do histórico ao futuro próximo. Para cada dia aberto, sorteia a meta do
 * dia e encaixa atendimentos em posições aleatórias dos blocos de trabalho, respeitando o intervalo
 * entre atendimentos do mesmo profissional. Sobra espaço livre na agenda de propósito. Regras:
 *   - nunca passa do fim do bloco (então respeita o almoço) e nunca sobrepõe no mesmo profissional;
 *   - atendimento já terminado: concluído, falta ou cancelado; em andamento ou futuro: confirmado,
 *     com uma parte cancelada (assim os quatro status aparecem na agenda);
 *   - `criadaEm` cai num dia de 1 a 30 dias antes do atendimento, sempre antes de agora. O dia é
 *     escolhido para equilibrar a quantidade de reservas criadas por dia, então o número de criadas
 *     fica parecido no passado e no futuro, sem concentrar nos últimos dias.
 */
export function planejarAgendaDemo(entrada: EntradaAgendaDemo): ReservaPlanejada[] {
  const sorteio = geradorDeNumeros(entrada.semente);
  const duracao = new Map(entrada.servicos.map((s) => [s.nome, s.duracao]));
  const agendados: { dia: string; pessoa: string; servico: string; inicio: Date; fim: Date }[] = [];

  for (const dia of diasDaAgenda(entrada.hoje)) {
    const diaSemana = diaDaSemana(dia);
    const meta = metaDoDia(dia, sorteio);
    const pessoas = entrada.equipe.filter((p) => p.dias.includes(diaSemana));
    if (pessoas.length === 0) continue;

    type Encaixe = { pessoa: string; servico: string; ini: number; fim: number };
    const doDia: Encaixe[] = [];
    let tentativas = 0;
    while (doDia.length < meta && tentativas < 2000) {
      tentativas += 1;
      const pessoa = pessoas[Math.floor(sorteio() * pessoas.length)];
      const servicosDaPessoa = pessoa.servicos.filter((nome) => duracao.has(nome));
      if (servicosDaPessoa.length === 0) continue;
      const servico = servicosDaPessoa[Math.floor(sorteio() * servicosDaPessoa.length)];
      const minutos = duracao.get(servico)!;
      const bloco = pessoa.blocos[Math.floor(sorteio() * pessoa.blocos.length)];
      const ultimoInicio = bloco[1] - minutos;
      if (ultimoInicio < bloco[0]) continue;
      // Início em passos de 5 minutos dentro do bloco: os horários ficam quebrados como numa agenda real.
      const passos = Math.floor((ultimoInicio - bloco[0]) / 5);
      const ini = bloco[0] + 5 * Math.floor(sorteio() * (passos + 1));
      const fim = ini + minutos;
      const conflita = doDia.some(
        (o) => o.pessoa === pessoa.nome && ini < o.fim + entrada.intervalo && o.ini < fim + entrada.intervalo,
      );
      if (conflita) continue;
      doDia.push({ pessoa: pessoa.nome, servico, ini, fim });
    }

    doDia.sort((a, b) => a.ini - b.ini);
    for (const encaixe of doDia) {
      agendados.push({
        dia,
        pessoa: encaixe.pessoa,
        servico: encaixe.servico,
        inicio: instanteLocal(dia, encaixe.ini),
        fim: instanteLocal(dia, encaixe.fim),
      });
    }
  }

  const diasDeCriacao = atribuirDiasDeCriacao(agendados.map((a) => a.dia), entrada.hoje, sorteio);
  const minutosDesdeMeiaNoite = (entrada.agora.getTime() - instanteLocal(entrada.hoje, 0).getTime()) / MINUTO_MS;
  const minutosAteAgora = Math.max(0, Math.floor(minutosDesdeMeiaNoite) - 60);

  return agendados.map((a, indice): ReservaPlanejada => {
    const status = statusDaReserva(sorteio(), a.inicio, a.fim, entrada.agora);
    const diaDeCriacao = diasDeCriacao[indice];
    // Criada de madrugada a tarde do próprio dia de criação; hoje, só até uma hora antes de agora.
    const criadaEm =
      diaDeCriacao < entrada.hoje
        ? instanteLocal(diaDeCriacao, Math.floor(sorteio() * 1440))
        : instanteLocal(diaDeCriacao, Math.floor(sorteio() * Math.max(1, minutosAteAgora)));
    return { pessoa: a.pessoa, servico: a.servico, inicio: a.inicio, fim: a.fim, status, criadaEm, cliente: indice };
  });
}

/**
 * Peso relativo de reservas criadas por dia da semana (0 = domingo). Reservas online sobem de quinta
 * a sábado e caem no domingo e na segunda, então o painel mostra um ritmo semanal.
 */
const PESO_DE_CRIACAO_POR_DIA_DA_SEMANA = [0.25, 0.6, 0.9, 1.0, 1.4, 1.6, 1.8] as const;

/**
 * Meta relativa de criação de um dia: peso do dia da semana × variação determinística (entre 0,8 e
 * 1,2), derivada da própria data. Não usa o sorteio, então a série não muda com a ordem do seed.
 */
function metaDeCriacao(dia: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dia.length; i += 1) {
    hash = Math.imul(hash ^ dia.charCodeAt(i), 16777619) >>> 0;
  }
  const variacao = 0.8 + 0.4 * (hash / 4294967296);
  return PESO_DE_CRIACAO_POR_DIA_DA_SEMANA[diaDaSemana(dia)] * variacao;
}

/**
 * Dia de criação de cada atendimento: dentro de 1 a ANTECEDENCIA_MAXIMA dias antes, nunca depois de
 * hoje. Dos dias possíveis, escolhe o que está mais abaixo da sua meta de criação (peso do dia da
 * semana e variação diária), com empate sorteado. Atendimentos com menos opções saem primeiro, para
 * ninguém ficar sem dia.
 */
function atribuirDiasDeCriacao(diasDosAtendimentos: readonly string[], hoje: string, sorteio: () => number): string[] {
  const inicioDaJanela = somarDias(hoje, -JANELA_DO_DESEMPENHO);
  const candidatosDe = (dia: string): string[] => {
    const cedo = somarDias(dia, -ANTECEDENCIA_MAXIMA);
    const tarde = somarDias(dia, -1) < hoje ? somarDias(dia, -1) : hoje;
    // Preferência: dentro da janela do painel. Atendimentos muito antigos caem fora dela.
    const dentroDaJanela = (cedo < inicioDaJanela ? inicioDaJanela : cedo);
    const intervalo = (de: string, ate: string): string[] => {
      const lista: string[] = [];
      for (let d = de; d <= ate; d = somarDias(d, 1)) lista.push(d);
      return lista;
    };
    const lista = intervalo(dentroDaJanela, tarde);
    return lista.length > 0 ? lista : intervalo(cedo, somarDias(dia, -1));
  };

  const carga = new Map<string, number>();
  const ordem = diasDosAtendimentos
    .map((dia, indice) => ({ indice, candidatos: candidatosDe(dia) }))
    .sort((a, b) => a.candidatos.length - b.candidatos.length || a.indice - b.indice);

  const resultado: string[] = new Array(diasDosAtendimentos.length);
  for (const item of ordem) {
    // Escolhe o dia com a menor carga em relação à sua meta (peso do dia da semana × variação).
    let menor = Infinity;
    let empatados: string[] = [];
    for (const dia of item.candidatos) {
      const proporcao = (carga.get(dia) ?? 0) / metaDeCriacao(dia);
      if (proporcao < menor - 1e-9) {
        menor = proporcao;
        empatados = [dia];
      } else if (Math.abs(proporcao - menor) <= 1e-9) {
        empatados.push(dia);
      }
    }
    const escolhido = empatados[Math.floor(sorteio() * empatados.length)];
    carga.set(escolhido, (carga.get(escolhido) ?? 0) + 1);
    resultado[item.indice] = escolhido;
  }
  return resultado;
}

function statusDaReserva(sorte: number, inicio: Date, fim: Date, agora: Date): StatusReservaDemo {
  if (fim.getTime() <= agora.getTime()) {
    if (sorte < 0.72) return "completed";
    if (sorte < 0.86) return "no_show";
    return "cancelled";
  }
  return sorte < 0.9 || inicio.getTime() <= agora.getTime() ? "confirmed" : "cancelled";
}
