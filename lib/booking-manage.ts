/**
 * Regras da tela de cancelar/remarcar (T7). Puras: o relógio entra como parâmetro.
 *
 * Espelha as checagens das RPCs cancel_booking e reschedule_booking, para que a tela
 * esconda os botões no mesmo momento em que o banco recusaria a ação. O banco continua
 * sendo a garantia final.
 */

export type SituacaoReserva = { status: string; inicio: Date; agora: Date; antecedenciaMinutos: number };

export type MotivoBloqueio = "cancelada" | "encerrada" | "ja_passou" | "prazo";

export type Situacao = { podeAlterar: true } | { podeAlterar: false; motivo: MotivoBloqueio };

const MINUTO_MS = 60_000;

export function situacaoDaReserva({ status, inicio, agora, antecedenciaMinutos }: SituacaoReserva): Situacao {
  if (status === "cancelled") return { podeAlterar: false, motivo: "cancelada" };
  if (status !== "confirmed") return { podeAlterar: false, motivo: "encerrada" };
  if (agora.getTime() >= inicio.getTime()) return { podeAlterar: false, motivo: "ja_passou" };
  // A RPC recusa quando now() > início − antecedência; então é permitido até esse instante.
  if (agora.getTime() > inicio.getTime() - antecedenciaMinutos * MINUTO_MS) {
    return { podeAlterar: false, motivo: "prazo" };
  }
  return { podeAlterar: true };
}
