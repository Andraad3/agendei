import { computeAvailability, type BusyInterval, type WorkingHoursInput } from "@/lib/availability";
import { addLocalDays, localTimeToUtcMs, localWeekday, timeOfDayToMs, utcOffsetMs } from "@/lib/time";

/**
 * Regras do primeiro passo da página pública: status de funcionamento, ordem dos serviços, próximo
 * horário livre e tamanho do nome no cartaz. Funções puras: o relógio e os dados chegam por parâmetro.
 */

export type Expediente = { weekday: number; start: string; end: string };

export type StatusNegocio = { aberto: boolean; rotulo: string };

const DIAS_DA_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "09:00:00" → "9h"; "19:30" → "19h30". */
export function horaCurta(hora: string): string {
  const [h, m] = hora.split(":").map(Number);
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

/** Hora com a preposição certa: "às 9h", "à 1h", "à meia-noite". */
function comPreposicao(hora: string): string {
  const [h, m] = hora.split(":").map(Number);
  if ((h === 0 || h === 24) && !m) return "à meia-noite";
  return `${h === 1 ? "à" : "às"} ${horaCurta(hora)}`;
}

function ateHora(hora: string): string {
  const [h, m] = hora.split(":").map(Number);
  return (h === 0 || h === 24) && !m ? "meia-noite" : horaCurta(hora);
}

/** Dia local "YYYY-MM-DD" do instante no fuso. */
export function diaNoFuso(agora: Date, fuso: string): string {
  return new Date(agora.getTime() + utcOffsetMs(agora.getTime(), fuso)).toISOString().slice(0, 10);
}

/** Une faixas que se tocam ou se sobrepõem (profissionais com expedientes diferentes). */
function unirFaixas(faixas: Expediente[]): { start: string; end: string }[] {
  const ordenadas = [...faixas].sort((a, b) => timeOfDayToMs(a.start) - timeOfDayToMs(b.start));
  const unidas: { start: string; end: string }[] = [];
  for (const { start, end } of ordenadas) {
    const ultima = unidas.at(-1);
    if (ultima && timeOfDayToMs(start) <= timeOfDayToMs(ultima.end)) {
      if (timeOfDayToMs(end) > timeOfDayToMs(ultima.end)) ultima.end = end;
    } else {
      unidas.push({ start, end });
    }
  }
  return unidas;
}

/**
 * "Aberto até 20h" ou "Fechado, abre às 9h", no fuso do negócio. Devolve null quando não há
 * expediente na semana: sem dado, a página não afirma nada.
 */
export function statusDoNegocio(agora: Date, fuso: string, expedientes: Expediente[]): StatusNegocio | null {
  const instante = agora.getTime();
  const hoje = diaNoFuso(agora, fuso);

  for (let deslocamento = 0; deslocamento <= 7; deslocamento++) {
    const dia = addLocalDays(hoje, deslocamento);
    const semana = localWeekday(dia);
    for (const faixa of unirFaixas(expedientes.filter((e) => e.weekday === semana))) {
      const inicio = localTimeToUtcMs(dia, faixa.start, fuso);
      const fim = localTimeToUtcMs(dia, faixa.end, fuso);
      if (instante >= fim) continue;
      if (instante >= inicio) return { aberto: true, rotulo: `Aberto até ${ateHora(faixa.end)}` };
      const quando = deslocamento === 0 ? "" : deslocamento === 1 ? "amanhã " : `${DIAS_DA_SEMANA[semana]} `;
      return { aberto: false, rotulo: `Fechado, abre ${quando}${comPreposicao(faixa.start)}` };
    }
  }
  return null;
}

/**
 * Mais reservados primeiro. Serviço sem histórico mantém a ordem em que o dono cadastrou, depois
 * dos que têm reservas; nunca depende do nome.
 */
export function ordenarPorRelevancia<T extends { id: string }>(servicos: T[], ranking: string[]): T[] {
  const posicao = new Map(ranking.map((id, indice) => [id, indice]));
  return servicos
    .map((servico, indice) => ({ servico, indice, rank: posicao.get(servico.id) ?? Number.POSITIVE_INFINITY }))
    .sort((a, b) => (a.rank === b.rank ? a.indice - b.indice : a.rank - b.rank))
    .map(({ servico }) => servico);
}

export type ServicoDaVitrine = { id: string; durationMinutes: number; staffIds: string[] };

export type ProximoHorarioInput = {
  /** Dias locais a examinar, em ordem. */
  dias: string[];
  timezone: string;
  now: Date;
  bufferMinutes: number;
  minNoticeMinutes: number;
  /** Já na ordem de relevância. */
  servicos: ServicoDaVitrine[];
  workingHours: WorkingHoursInput[];
  busy: BusyInterval[];
};

export type ProximoHorario = { servicoId: string; staffId: string; dia: string; inicio: string };

/**
 * Primeiro horário livre: o dia mais próximo com vaga e, nele, o serviço mais relevante que cabe.
 * Usa o mesmo `computeAvailability` dos passos seguintes, então nunca oferece o que o fluxo recusaria.
 */
export function proximoHorarioLivre(input: ProximoHorarioInput): ProximoHorario | null {
  for (const dia of input.dias) {
    for (const servico of input.servicos) {
      if (servico.staffIds.length === 0) continue;
      const [slot] = computeAvailability({
        date: dia,
        timezone: input.timezone,
        durationMinutes: servico.durationMinutes,
        bufferMinutes: input.bufferMinutes,
        minNoticeMinutes: input.minNoticeMinutes,
        now: input.now,
        staffIds: servico.staffIds,
        workingHours: input.workingHours,
        busy: input.busy,
      });
      if (slot) return { servicoId: servico.id, staffId: slot.staffIds[0], dia, inicio: slot.start };
    }
  }
  return null;
}

/**
 * Quantas letras a linha do cartaz precisa comportar: a maior palavra ou o nome dividido em
 * `linhas`, o que for maior. O CSS converte isso em tamanho de fonte, sem estourar a largura.
 */
export function letrasDoCartaz(nome: string, linhas: number): number {
  const palavras = nome.trim().split(/\s+/);
  const maior = Math.max(...palavras.map((p) => [...p].length));
  return Math.max(maior, Math.ceil([...nome.trim()].length / linhas), 6);
}
