import { notFound } from "next/navigation";

/**
 * Destino da reescrita do proxy quando o slug não existe (ver proxy.ts). É uma rota estática: o
 * notFound() roda no pré-render, antes de qualquer streaming, e a resposta sai com status 404.
 * Não remova do RESERVED_SLUGS (lib/slug.ts): um negócio com este slug seria inalcançável.
 */
export default function NegocioNaoEncontrado() {
  notFound();
}
