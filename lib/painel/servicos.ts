/** Serviços do painel (consultas em `withOwner`; a RLS limita ao dono). */
import { withOwner, type Sql } from "@/lib/db/client";

export type ServicoDoPainel = {
  id: string;
  name: string;
  duration_minutes: number;
  price_cents: number;
  active: boolean;
};

export type DadosServico = {
  name: string;
  durationMinutes: number;
  priceCents: number;
  active: boolean;
};

export async function listarServicos(userId: string, businessId: string, sql?: Sql): Promise<ServicoDoPainel[]> {
  return withOwner(
    userId,
    (tx) => tx<ServicoDoPainel[]>`
      select id, name, duration_minutes, price_cents, active
      from public.services
      where business_id = ${businessId}::uuid
      order by created_at, name`,
    sql,
  );
}

export async function criarServico(
  userId: string,
  businessId: string,
  dados: DadosServico,
  sql?: Sql,
): Promise<void> {
  await withOwner(
    userId,
    (tx) => tx`
      insert into public.services (business_id, name, duration_minutes, price_cents, active)
      values (${businessId}::uuid, ${dados.name}, ${dados.durationMinutes}, ${dados.priceCents}, ${dados.active})`,
    sql,
  );
}

/** Devolve false se o serviço não existe ou não é do dono. */
export async function atualizarServico(
  userId: string,
  id: string,
  dados: DadosServico,
  sql?: Sql,
): Promise<boolean> {
  const linhas = await withOwner(
    userId,
    (tx) => tx<{ id: string }[]>`
      update public.services
         set name = ${dados.name},
             duration_minutes = ${dados.durationMinutes},
             price_cents = ${dados.priceCents},
             active = ${dados.active}
       where id = ${id}::uuid
       returning id`,
    sql,
  );
  return linhas.length > 0;
}

/**
 * Apaga o serviço. Com reservas, a FK (sem cascade) lança erro 23503: quem chama mostra
 * "desative em vez de excluir". Devolve false se não existe ou não é do dono.
 */
export async function excluirServico(userId: string, id: string, sql?: Sql): Promise<boolean> {
  const linhas = await withOwner(
    userId,
    (tx) => tx<{ id: string }[]>`delete from public.services where id = ${id}::uuid returning id`,
    sql,
  );
  return linhas.length > 0;
}
