/**
 * Identificador do visitante, sem cookie e sem guardar IP. Funções puras (o segredo entra como
 * parâmetro; quem lê o ambiente é lib/analytics/segredo.ts).
 *
 *   visitor_id = primeiros 32 hex de HMAC-SHA256(segredo, dia UTC + "|" + slug + "|" + ip + "|" + ua)
 *
 * O dia entra na conta, então o id muda todo dia (é "visitante único por dia", somado nos
 * períodos). IP e user agent só existem na memória do request: nunca vão para log nem para o banco.
 */
import { createHmac } from "node:crypto";

/** Dia UTC ("YYYY-MM-DD") de um instante. */
export function diaUtc(instante: Date): string {
  return instante.toISOString().slice(0, 10);
}

export function visitorIdDe(entrada: {
  segredo: string;
  instante: Date;
  slug: string;
  ip: string;
  userAgent: string;
}): string {
  const mensagem = `${diaUtc(entrada.instante)}|${entrada.slug}|${entrada.ip}|${entrada.userAgent}`;
  return createHmac("sha256", entrada.segredo).update(mensagem, "utf8").digest("hex").slice(0, 32);
}
