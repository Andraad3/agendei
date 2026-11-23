/**
 * Formatação em pt-BR das métricas do Desempenho. Funções puras.
 */
import type { DirecaoVariacao, Variacao } from "./metricas";

const MOEDA = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const INTEIRO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const PERCENTUAL = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1, minimumFractionDigits: 0 });

/** Centavos inteiros para "R$ 1.234,00". O espaço do Intl (não quebrável) vira espaço comum. */
export function formatarReais(centavos: number): string {
  return MOEDA.format(centavos / 100).replace(/ /g, " ");
}

/** Contagem inteira em pt-BR ("1.234"). */
export function formatarInteiro(valor: number): string {
  return INTEIRO.format(valor);
}

/** Fração (0,05) para "5%" (até uma casa decimal). */
export function formatarFracao(fracao: number): string {
  return PERCENTUAL.format(fracao).replace(/ /g, " ");
}

/**
 * Texto da variação, sem a cor: "+12% vs. 30 dias anteriores", "−4% …" ou "—" sem base.
 * O sinal de menos é o caractere "−" (U+2212), como na tipografia.
 */
export function textoDaVariacao(variacaoAtual: Variacao, dias: number): string {
  if (variacaoAtual.percentual === null) return "—";
  const p = variacaoAtual.percentual;
  const sinal = p > 0 ? "+" : p < 0 ? "−" : "";
  return `${sinal}${Math.abs(p)}% vs. ${dias} dias anteriores`;
}

/**
 * Se a variação é boa ou ruim para o dono. Quando "menor é melhor" (receita perdida), a queda é
 * boa notícia e a alta é a ruim; nas demais métricas vale o contrário.
 */
export function sentidoDaVariacao(direcao: DirecaoVariacao, menorEhMelhor = false): "bom" | "ruim" | "neutro" {
  if (direcao !== "alta" && direcao !== "baixa") return "neutro";
  return (direcao === "alta") !== menorEhMelhor ? "bom" : "ruim";
}
