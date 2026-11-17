/**
 * Gravação dos eventos (servidor). Só aqui e na rota falam com o banco do analytics.
 *
 * O IP e o user agent chegam como parâmetros e ficam só nesta função: não vão para o banco nem
 * para log. O que o banco recebe é o visitor_id (um hash do dia) e o tipo do evento.
 */
import { withAnon, type Sql } from "@/lib/db/client";
import type { PassoDoEvento, TipoDeEvento } from "./tipos";
import { visitorIdDe } from "./visitante";

export type EntradaDoEvento = {
  slug: string;
  kind: TipoDeEvento;
  serviceId?: string;
  step?: PassoDoEvento;
};

/** A requisição vem do dono ou de um profissional do negócio? (olha a sessão sem renovar) */
export async function visitanteDaCasa(idHashSessao: Buffer, slug: string, sql?: Sql): Promise<boolean> {
  const linhas = await withAnon(
    (tx) => tx<{ ok: boolean }[]>`select app.visitante_da_casa(${idHashSessao}::bytea, ${slug}::text) as ok`,
    sql,
  );
  return linhas[0]?.ok === true;
}

/** Grava o evento pela função app.record_event (valida, deduplica e limita lá dentro). */
export async function gravarEvento(
  entrada: EntradaDoEvento & { visitorId: string },
  sql?: Sql,
): Promise<void> {
  await withAnon(
    (tx) => tx`select app.record_event(
      ${entrada.slug}::text,
      ${entrada.kind}::text,
      ${entrada.serviceId ?? null}::uuid,
      ${entrada.step ?? null}::text,
      ${entrada.visitorId}::text)`,
    sql,
  );
}

/**
 * Monta o visitor_id a partir do IP e do user agent (só em memória) e grava o evento. Se a
 * requisição vier de uma sessão do dono ou de um profissional do negócio, não grava nada.
 */
export async function registrarEvento(
  entrada: {
    evento: EntradaDoEvento;
    segredo: string;
    ip: string;
    userAgent: string;
    idHashSessao: Buffer | null;
    agora: Date;
  },
  sql?: Sql,
): Promise<"gravado" | "da-casa"> {
  if (entrada.idHashSessao && (await visitanteDaCasa(entrada.idHashSessao, entrada.evento.slug, sql))) {
    return "da-casa";
  }
  const visitorId = visitorIdDe({
    segredo: entrada.segredo,
    instante: entrada.agora,
    slug: entrada.evento.slug,
    ip: entrada.ip,
    userAgent: entrada.userAgent,
  });
  await gravarEvento({ ...entrada.evento, visitorId }, sql);
  return "gravado";
}
