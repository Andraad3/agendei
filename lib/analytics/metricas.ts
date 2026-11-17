/**
 * Definições das métricas do Desempenho. Funções puras: nada de banco, relógio ou fuso aqui.
 * As consultas em lib/painel/desempenho.ts só somam; quem decide o que conta como receita,
 * previsão, conversão, ticket e variação é este arquivo.
 *
 * Receita do período (pela data do atendimento, com o preço congelado da reserva):
 *   - realizada: status `completed`, ou `confirmed` cujo fim já passou;
 *   - perdida:   `cancelled` e `no_show`.
 * Receita PREVISTA não depende do período escolhido: são as confirmadas que começam entre agora e
 * agora + N dias (ver estaNaPrevisao). A consulta SQL usa as mesmas regras; o teste de banco confere.
 */

export type StatusReserva = "confirmed" | "cancelled" | "completed" | "no_show";
export type SituacaoReceita = "realizada" | "perdida";

/**
 * Situação de uma reserva do período para a receita. `fim` é o fim do atendimento e `agora` o
 * instante da consulta. Confirmada que ainda não terminou não entra aqui (a previsão cuida dela).
 * Devolve null para o que não conta.
 */
export function situacaoDaReceita(status: string, fim: Date, agora: Date): SituacaoReceita | null {
  switch (status) {
    case "completed":
      return "realizada";
    case "confirmed":
      return fim.getTime() <= agora.getTime() ? "realizada" : null;
    case "cancelled":
    case "no_show":
      return "perdida";
    default:
      return null;
  }
}

/**
 * Entra na previsão: confirmada que começa depois de agora e até `limite` (agora + N dias).
 */
export function estaNaPrevisao(status: string, inicio: Date, agora: Date, limite: Date): boolean {
  return status === "confirmed" && inicio.getTime() > agora.getTime() && inicio.getTime() <= limite.getTime();
}

/**
 * Conversão: reservas ÷ visitantes. Sem visitantes, 0 (nunca NaN nem infinito).
 * Devolve a fração (0,05 = 5%).
 */
export function taxaDeConversao(reservas: number, visitantes: number): number {
  if (visitantes <= 0) return 0;
  return reservas / visitantes;
}

/**
 * Ticket médio: receita realizada ÷ reservas realizadas, em centavos inteiros (arredondado).
 * Sem reservas realizadas, 0.
 */
export function ticketMedio(receitaRealizadaCents: number, quantidadeRealizadas: number): number {
  if (quantidadeRealizadas <= 0) return 0;
  return Math.round(receitaRealizadaCents / quantidadeRealizadas);
}

export type DirecaoVariacao = "alta" | "baixa" | "estavel" | "sem-base";

export type Variacao = {
  /** Variação em % arredondada para inteiro. Null quando o período anterior é 0. */
  percentual: number | null;
  direcao: DirecaoVariacao;
};

/**
 * Variação do atual contra o anterior, em %. Anterior 0 não tem base de comparação: "sem-base"
 * (a tela mostra "—"). A direção sai do percentual já arredondado, para o sinal nunca contradizer
 * o número mostrado (ex.: +0,3% vira "0%", estável).
 */
export function variacao(atual: number, anterior: number): Variacao {
  if (anterior === 0) return { percentual: null, direcao: "sem-base" };
  const percentual = Math.round(((atual - anterior) / anterior) * 100) || 0;
  if (percentual > 0) return { percentual, direcao: "alta" };
  if (percentual < 0) return { percentual, direcao: "baixa" };
  return { percentual: 0, direcao: "estavel" };
}
