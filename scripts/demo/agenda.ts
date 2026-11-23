/**
 * Planejamento da agenda da demonstração. Funções puras (sem banco, sem relógio implícito): o seed
 * recebe `agora` e devolve as reservas com horário, status e `created_at` já decididos.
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
const DIA_MS = 24 * HORA_MS;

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

/**
 * Dias da janela da demonstração: da segunda-feira da semana de `hoje` até o sábado da semana
 * seguinte, sem domingos. Assim a semana atual sempre tem reservas, inclusive num domingo.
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
  /** Dias locais "AAAA-MM-DD" a preencher, em ordem. */
  dias: readonly string[];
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

/**
 * Reservas da demonstração. Para cada dia, cada profissional preenche os próprios blocos de
 * trabalho com atendimentos espaçados pelo intervalo do negócio. Regras:
 *   - nunca passa do fim do bloco (então respeita o almoço) e nunca sobrepõe no mesmo profissional;
 *   - atendimento já terminado: concluído, falta ou cancelado; em andamento ou futuro: confirmado,
 *     com uma parte cancelada (assim os quatro status aparecem na agenda);
 *   - `criadaEm` nunca é o instante do seed: reservas passadas nascem de 1 a 7 dias antes do
 *     atendimento, e reservas futuras nascem nos últimos 6 dias. O pico de "criadas hoje" some.
 */
export function planejarAgendaDemo(entrada: EntradaAgendaDemo): ReservaPlanejada[] {
  const sorteio = geradorDeNumeros(entrada.semente);
  const duracao = new Map(entrada.servicos.map((s) => [s.nome, s.duracao]));
  const planos: ReservaPlanejada[] = [];
  let cliente = 0;

  for (const dia of entrada.dias) {
    const diaSemana = diaDaSemana(dia);
    for (const pessoa of entrada.equipe) {
      if (!pessoa.dias.includes(diaSemana)) continue;
      const servicosDaPessoa = pessoa.servicos.filter((nome) => duracao.has(nome));

      for (const [inicioBloco, fimBloco] of pessoa.blocos) {
        let cursor = inicioBloco;
        while (cursor < fimBloco) {
          // Um espaço livre de vez em quando: a agenda não fica cheia de ponta a ponta.
          if (sorteio() < 0.3) {
            cursor += 30;
            continue;
          }
          const servico = servicosDaPessoa[Math.floor(sorteio() * servicosDaPessoa.length)];
          const minutos = duracao.get(servico)!;
          if (cursor + minutos > fimBloco) break;

          const inicio = instanteLocal(dia, cursor);
          const fim = new Date(inicio.getTime() + minutos * MINUTO_MS);
          const sorte = sorteio();
          const status = statusDaReserva(sorte, inicio, fim, entrada.agora);
          const criadaEm = criadaEmDaReserva(sorteio(), inicio, entrada.agora);

          planos.push({ pessoa: pessoa.nome, servico, inicio, fim, status, criadaEm, cliente });
          cliente += 1;
          cursor += minutos + entrada.intervalo + [0, 15, 30][Math.floor(sorteio() * 3)];
        }
      }
    }
  }
  return planos;
}

function statusDaReserva(sorte: number, inicio: Date, fim: Date, agora: Date): StatusReservaDemo {
  if (fim.getTime() <= agora.getTime()) {
    if (sorte < 0.72) return "completed";
    if (sorte < 0.86) return "no_show";
    return "cancelled";
  }
  return sorte < 0.9 || inicio.getTime() <= agora.getTime() ? "confirmed" : "cancelled";
}

function criadaEmDaReserva(sorte: number, inicio: Date, agora: Date): Date {
  if (inicio.getTime() <= agora.getTime()) {
    // Passada (ou em andamento): criada de 1 a 7 dias antes do atendimento.
    return new Date(inicio.getTime() - (1 + Math.floor(sorte * 7)) * DIA_MS);
  }
  // Futura: criada nas últimas 6 dias, sempre antes do agora (nunca no futuro, nunca todas agora).
  return new Date(agora.getTime() - HORA_MS - Math.floor(sorte * 6 * DIA_MS));
}
