/**
 * Definições das métricas do Desempenho. Funções puras: nada de banco, relógio ou fuso aqui.
 * As consultas em lib/painel/desempenho.ts só somam; quem decide o que conta como receita,
 * conversão, ticket e variação é este arquivo.
 *
 * Receita (pela data do atendimento, com o preço congelado da reserva):
 *   - realizada: status `completed`, ou `confirmed` cujo fim já passou;
 *   - prevista:  `confirmed` que ainda não terminou (inclui a que está em andamento);
 *   - perdida:   `cancelled` e `no_show`.
 * A consulta SQL (lib/painel/desempenho.ts) usa a mesma regra; o teste de banco confere as duas.
 */

export type StatusReserva = "confirmed" | "cancelled" | "completed" | "no_show";
export type SituacaoReceita = "realizada" | "prevista" | "perdida";

/**
 * Situação de uma reserva para a receita. `fim` é o fim do atendimento e `agora` o instante da
 * consulta. Devolve null só para um status desconhecido.
 */
export function situacaoDaReceita(status: string, fim: Date, agora: Date): SituacaoReceita | null {
  switch (status) {
    case "completed":
      return "realizada";
    case "confirmed":
      return fim.getTime() <= agora.getTime() ? "realizada" : "prevista";
    case "cancelled":
    case "no_show":
      return "perdida";
    default:
      return null;
  }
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
