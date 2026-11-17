/**
 * Regras do rastreador no navegador (sem cookie, sem storage). Funções puras: quem toca o DOM e
 * envia é components/analytics/rastreador.tsx.
 */
import { TIPOS_DE_CLIQUE, type TipoDeClique } from "./tipos";

export type EventoDeClique = { kind: TipoDeClique; serviceId?: string };

/**
 * Lê o `data-evento` (e `data-servico`) de um elemento clicado. Devolve null para qualquer outra
 * coisa: um clique sem marca não gera evento, e service_click sem id também não.
 */
export function eventoDoClique(dados: { evento?: string; servico?: string }): EventoDeClique | null {
  const tipo = dados.evento;
  if (!tipo || !(TIPOS_DE_CLIQUE as readonly string[]).includes(tipo)) return null;
  const kind = tipo as TipoDeClique;
  if (kind === "service_click") {
    if (!dados.servico) return null;
    return { kind, serviceId: dados.servico };
  }
  return { kind };
}

/** Corpo JSON do POST /api/eventos (o mesmo para sendBeacon e fetch). */
export function corpoDoEvento(evento: { slug: string; kind: string; serviceId?: string; step?: string }): string {
  return JSON.stringify(evento);
}
