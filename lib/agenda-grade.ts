import { localDayRange, parseTstzRange, utcToZonedParts, weekdayOfLocalDate } from "./agenda";

export type HorarioDaAgenda = { weekday: number; start_time: string; end_time: string };
export type BloqueioDaAgenda = { id: string; period: string };
export type CalendarioDaAgenda = Record<string, { horarios: HorarioDaAgenda[]; bloqueios: BloqueioDaAgenda[] }>;
export type Faixa = { start: number; end: number };

export function minutoLocal(time: string): number {
  const [hour, minute, second = 0] = time.split(":").map(Number);
  return hour * 60 + minute + second / 60;
}

export function horaDaGrade(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(Math.floor(minute % 60)).padStart(2, "0")}`;
}

/** Recorta o intervalo nas bordas do dia para representar também reservas que cruzam a meia-noite. */
export function projetorDoDia(date: string, timezone: string) {
  const { from, to } = localDayRange(date, timezone);
  return (start: Date, end: Date): Faixa | null => {
    if (end <= from || start >= to) return null;
    const inicio = start <= from ? 0 : minutoLocal(utcToZonedParts(start, timezone).time);
    const fim = end >= to ? 1440 : minutoLocal(utcToZonedParts(end, timezone).time);
    // Na hora repetida, um compromisso ainda tem duração mesmo se a hora local retroceder.
    return { start: inicio, end: fim > inicio ? fim : Math.min(1440, inicio + (+end - +start) / 60_000) };
  };
}

export function expedienteDoDia(calendario: CalendarioDaAgenda, ids: string[], date: string) {
  const weekday = weekdayOfLocalDate(date);
  const faixas = ids.flatMap((id) => (calendario[id]?.horarios ?? [])
    .filter((horario) => horario.weekday === weekday)
    .map((horario) => ({ start: minutoLocal(horario.start_time), end: minutoLocal(horario.end_time) })))
    .sort((a, b) => a.start - b.start);

  // Na semana do dono, o expediente é a união das faixas da equipe.
  const uniao: Faixa[] = [];
  for (const faixa of faixas) {
    const anterior = uniao.at(-1);
    if (anterior && faixa.start <= anterior.end) anterior.end = Math.max(anterior.end, faixa.end);
    else uniao.push(faixa);
  }
  return uniao;
}

export function bloqueiosDoDia(calendario: CalendarioDaAgenda, ids: string[], projetar: ReturnType<typeof projetorDoDia>) {
  return ids.flatMap((id) => (calendario[id]?.bloqueios ?? []).flatMap((bloqueio) => {
    const periodo = parseTstzRange(bloqueio.period);
    const posicao = periodo && projetar(periodo.start, periodo.end);
    return posicao ? [{ ...posicao, id: bloqueio.id, staffId: id }] : [];
  }));
}

/** Divide apenas os grupos que se sobrepõem em pistas, reaproveitando cada pista livre. */
export function distribuirSobreposicoes<T extends Faixa>(faixas: T[], minimo = 0) {
  const ordenadas = [...faixas].sort((a, b) => a.start - b.start || b.end - a.end);
  const resultado: (T & { pista: number; pistas: number })[] = [];
  let grupo: { faixa: T; pista: number }[] = [];
  let fins: number[] = [];

  function fecharGrupo() {
    for (const { faixa, pista } of grupo) resultado.push({ ...faixa, pista, pistas: fins.length });
    grupo = [];
    fins = [];
  }

  for (const faixa of ordenadas) {
    if (fins.every((fim) => fim <= faixa.start)) fecharGrupo();
    const livre = fins.findIndex((fim) => fim <= faixa.start);
    const pista = livre < 0 ? fins.length : livre;
    fins[pista] = Math.max(faixa.end, faixa.start + minimo);
    grupo.push({ faixa, pista });
  }
  fecharGrupo();
  return resultado;
}
