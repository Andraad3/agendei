import { withAnon } from "@/lib/db/client";

/**
 * Existe um negócio com este slug público? Roda como agendei_anon (página pública). Usada pelo
 * proxy antes do envio da página, para que um slug inexistente responda 404 de verdade.
 */
export async function existeNegocioComSlug(slug: string): Promise<boolean> {
  return withAnon(async (tx) => {
    const linhas = await tx`select 1 from public.businesses where slug = ${slug} limit 1`;
    return linhas.length > 0;
  });
}
