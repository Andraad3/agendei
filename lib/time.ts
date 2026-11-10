/**
 * Utilitários de data/hora do domínio. Puros: não leem o relógio nem o fuso da máquina.
 *
 * Convenções:
 *   * "data local" = "YYYY-MM-DD" no fuso do negócio.
 *   * "hora local" = "HH:MM[:SS]" no fuso do negócio.
 *   * "relógio" (wall ms) = ms de um horário local tratado como se fosse UTC. Só serve
 *     para aritmética de calendário; para virar um instante real use `localToUtcMs`.
 *
 * Política para horários locais que não existem ou são ambíguos (transições de DST):
 *   * Gap (ex.: 02:30 no dia em que o relógio pula de 02:00 para 03:00): usa o offset
 *     anterior à transição, então o horário "empurra" para frente (02:30 vira 03:30).
 *   * Ambíguo (ex.: 01:30 no dia em que o relógio volta de 02:00 para 01:00): usa a
 *     primeira ocorrência, ou seja, a menor instante (offset anterior à transição).
 */

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

/** Meia-noite da data local, em ms de relógio. Lança RangeError se a data for inválida. */
export function localDateToWallMs(date: string): number {
  const m = DATE_RE.exec(date);
  if (!m) throw new RangeError(`data inválida (esperado YYYY-MM-DD): ${date}`);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const ms = Date.UTC(y, mo - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    throw new RangeError(`data inexistente: ${date}`);
  }
  return ms;
}

/** Soma dias a uma data local "YYYY-MM-DD" (aritmética de calendário, sem fuso). */
export function addLocalDays(date: string, days: number): string {
  return new Date(localDateToWallMs(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Dia da semana da data local: 0 = domingo ... 6 = sábado (como `extract(dow)`). */
export function localWeekday(date: string): number {
  return new Date(localDateToWallMs(date)).getUTCDay();
}

/** "HH:MM" ou "HH:MM:SS" → ms desde a meia-noite. "24:00" é aceito como fim do dia. */
export function timeOfDayToMs(time: string): number {
  const m = TIME_RE.exec(time);
  if (!m) throw new RangeError(`hora inválida (esperado HH:MM[:SS]): ${time}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  const s = Number(m[3] ?? "0");
  if (h > 24 || min > 59 || s > 59 || (h === 24 && (min > 0 || s > 0))) {
    throw new RangeError(`hora fora do intervalo: ${time}`);
  }
  return ((h * 60 + min) * 60 + s) * 1000;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Offset do fuso em ms (relógio local − UTC) no instante dado. */
export function utcOffsetMs(instantMs: number, timeZone: string): number {
  const parts = formatterFor(timeZone).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return wall - Math.floor(instantMs / 1000) * 1000;
}

/**
 * Converte um horário de relógio local (ms de relógio, ver `localDateToWallMs`) no
 * instante UTC correspondente no fuso `timeZone`. Ver a política no topo do arquivo.
 */
export function localToUtcMs(wallMs: number, timeZone: string): number {
  // Offsets de antes e depois: uma transição de DST nunca cai dentro de ±1 dia do
  // mesmo horário, então esses dois valores cobrem o caso.
  const before = utcOffsetMs(wallMs - DAY_MS, timeZone);
  const after = utcOffsetMs(wallMs + DAY_MS, timeZone);
  const candidates = new Set<number>();
  for (const offset of [before, after]) {
    const instant = wallMs - offset;
    if (utcOffsetMs(instant, timeZone) === offset) candidates.add(instant);
  }
  if (candidates.size === 0) return wallMs - before; // gap: empurra para frente
  return Math.min(...candidates); // 1 válido: ele; 2 válidos (ambíguo): o primeiro
}

/** Intervalo [startMs, endMs) de um dia local, em instantes UTC. */
export function localDayBounds(date: string, timeZone: string): { startMs: number; endMs: number } {
  const wall = localDateToWallMs(date);
  return {
    startMs: localToUtcMs(wall, timeZone),
    endMs: localToUtcMs(wall + DAY_MS, timeZone),
  };
}

/** Instante UTC de um horário local de uma data local. */
export function localTimeToUtcMs(date: string, time: string, timeZone: string): number {
  return localToUtcMs(localDateToWallMs(date) + timeOfDayToMs(time), timeZone);
}
