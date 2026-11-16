import "server-only";
import { withAnon, type Sql } from "@/lib/db/client";
import type { FotoPublica } from "./galeria";

/**
 * Fotos dos serviços para a página pública (papel agendei_anon). A RLS (service_photos_anon_public_read,
 * migration 0011) só devolve fotos de serviço ATIVO, e o grant de coluna não inclui business_id nem
 * created_at. O chamador passa só os ids dos serviços ativos que já listou.
 */
export async function listarFotosDosServicos(servicoIds: string[], sql?: Sql): Promise<FotoPublica[]> {
  if (servicoIds.length === 0) return [];
  return withAnon(
    (tx) => tx<FotoPublica[]>`
      select id, service_id, key, alt, position, width, height
        from public.service_photos
       where service_id = any(${servicoIds}::uuid[])
       order by service_id, position`,
    sql,
  );
}
