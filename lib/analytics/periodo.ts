/**
 * Períodos do Desempenho. Função pura: o "hoje" entra como parâmetro (data local do negócio).
 *
 * Um período de N dias são N dias locais inteiros, incluindo hoje: os últimos 7 dias são hoje e
 * mais 6 dias antes. O período de comparação é o imediatamente anterior, do mesmo tamanho.
 *
 * Fuso: as datas são do fuso do negócio ("YYYY-MM-DD"). Os instantes [inicio, fim) de cada período
 * vêm de `localDayRange` (lib/agenda.ts), então um dia de horário de verão tem 23 ou 25 horas.
 */
import { addDaysToLocalDate, localDayRange } from "@/lib/agenda";

export const PERIODOS = [7, 30, 90] as const;
export type Periodo = (typeof PERIODOS)[number];
export const PERIODO_PADRAO: Periodo = 30;

/** Lê `?periodo=` da URL. Qualquer valor fora de 7, 30 ou 90 cai no padrão. */
export function lerPeriodo(valor: string | string[] | undefined | null): Periodo {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  if (bruto === undefined || bruto === null || !/^\d+$/.test(bruto)) return PERIODO_PADRAO;
  const numero = Number(bruto);
  return (PERIODOS as readonly number[]).includes(numero) ? (numero as Periodo) : PERIODO_PADRAO;
}

/** Intervalo de dias locais, inclusive nas duas pontas ("YYYY-MM-DD"). */
export type IntervaloLocal = { de: string; ate: string };

/** O mesmo intervalo em instantes UTC: `inicio` incluído, `fim` excluído. */
export type IntervaloInstantes = { inicio: Date; fim: Date };

export type IntervalosDoPeriodo = {
  atual: IntervaloLocal;
  anterior: IntervaloLocal;
};

/**
 * Períodos local de `dias` dias: o atual termina hoje e o anterior termina na véspera do início do
 * atual. Ex.: hoje = 2026-11-17, 7 dias → atual 11-11..11-17, anterior 11-04..11-10.
 */
export function intervalosDoPeriodo(hoje: string, dias: number): IntervalosDoPeriodo {
  if (!Number.isInteger(dias) || dias < 1) throw new RangeError(`dias inválido: ${dias}`);
  const atualDe = addDaysToLocalDate(hoje, -(dias - 1));
  const anteriorAte = addDaysToLocalDate(atualDe, -1);
  const anteriorDe = addDaysToLocalDate(anteriorAte, -(dias - 1));
  return {
    atual: { de: atualDe, ate: hoje },
    anterior: { de: anteriorDe, ate: anteriorAte },
  };
}

/** Converte um intervalo local em instantes UTC, no fuso do negócio. */
export function instantesDoIntervalo(intervalo: IntervaloLocal, fuso: string): IntervaloInstantes {
  return {
    inicio: localDayRange(intervalo.de, fuso).from,
    fim: localDayRange(intervalo.ate, fuso).to,
  };
}

/** Todas as datas locais do intervalo, em ordem (inclusive). */
export function diasDoIntervalo(intervalo: IntervaloLocal): string[] {
  const dias: string[] = [];
  for (let dia = intervalo.de; dia <= intervalo.ate; dia = addDaysToLocalDate(dia, 1)) {
    dias.push(dia);
  }
  return dias;
}
