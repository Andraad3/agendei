import "server-only";
import { withAnon } from "@/lib/db/client";

/**
 * Consultas da página pública de reserva (papel agendei_anon). Colunas explícitas: o anon
 * tem grant de coluna em businesses e staff (ver db/migrations/0002_rls_grants.sql).
 */

export type NegocioPublico = {
  id: string; name: string; slug: string; timezone: string; bio: string | null;
  whatsapp: string | null; instagram: string | null; address: string | null; accent_color: string;
  photo_key: string | null;
  banner_key: string | null;
  banner_tint: string | null;
};
export type ServicoPublico = { id: string; name: string; duration_minutes: number; price_cents: number };
export type ProfissionalPublico = { id: string; name: string; photo_key: string | null };

export async function buscarNegocioPorSlug(slug: string): Promise<NegocioPublico | null> {
  return withAnon(async (tx) => {
    const [linha] = await tx<NegocioPublico[]>`
      select id, name, slug, timezone, bio, whatsapp, instagram, address, accent_color, photo_key, banner_key, banner_tint
      from public.businesses where slug = ${slug} limit 1`;
    return linha ?? null;
  });
}

export async function listarServicos(businessId: string): Promise<ServicoPublico[]> {
  return withAnon((tx) => tx<ServicoPublico[]>`
    select id, name, duration_minutes, price_cents
    from public.services
    where business_id = ${businessId}::uuid and active
    order by created_at, name`);
}

/** Um serviço ativo do negócio, ou null. */
export async function buscarServico(businessId: string, servicoId: string): Promise<ServicoPublico | null> {
  return withAnon(async (tx) => {
    const [linha] = await tx<ServicoPublico[]>`
      select id, name, duration_minutes, price_cents
      from public.services
      where id = ${servicoId}::uuid and business_id = ${businessId}::uuid and active
      limit 1`;
    return linha ?? null;
  });
}

/** Profissionais ativos do negócio que fazem o serviço, por nome. */
export async function listarProfissionais(businessId: string, servicoId: string): Promise<ProfissionalPublico[]> {
  return withAnon((tx) => tx<ProfissionalPublico[]>`
    select s.id, s.name, s.photo_key
    from public.staff s
    where s.business_id = ${businessId}::uuid
      and s.active
      and exists (
        select 1 from public.staff_services ss
        where ss.staff_id = s.id and ss.service_id = ${servicoId}::uuid
      )
    order by s.name, s.id`);
}

/** Nome de um profissional do negócio (ativo), ou null. */
export async function buscarNomeProfissional(businessId: string, staffId: string): Promise<string | null> {
  return withAnon(async (tx) => {
    const [linha] = await tx<{ name: string }[]>`
      select name from public.staff
      where id = ${staffId}::uuid and business_id = ${businessId}::uuid
      limit 1`;
    return linha?.name ?? null;
  });
}

/**
 * create_booking como a página pública (agendei_anon). Devolve os dados do bilhete. Os erros de
 * regra chegam como PostgresError com `hint` (ver pgHint em lib/db/client.ts).
 */
export async function criarReserva(entrada: {
  businessId: string;
  servicoId: string;
  staffId: string;
  inicio: string;
  nome: string;
  email: string;
  telefone: string;
}) {
  return withAnon(async (tx) => {
    const [linha] = await tx<{ id: string; fim: Date; preco: number | null }[]>`
      select id, upper(period) as fim, price_cents as preco from public.create_booking(
        ${entrada.businessId}::uuid,
        ${entrada.servicoId}::uuid,
        ${entrada.staffId}::uuid,
        ${entrada.inicio}::timestamptz,
        ${entrada.nome}::text,
        ${entrada.email}::text,
        ${entrada.telefone}::text)`;
    return linha;
  });
}
