/**
 * Profissionais (staff) e os serviços que cada um faz (staff_services). Consultas em `withOwner`.
 */
import { withOwner, type Sql, type Tx } from "@/lib/db/client";

export type StaffDoPainel = { id: string; name: string; email: string | null; active: boolean; photo_key: string | null };
export type ServicoResumo = { id: string; name: string; active: boolean };
export type VinculoStaffServico = { staff_id: string; service_id: string };

export type DadosProfissional = {
  name: string;
  email: string | null;
  active: boolean;
  serviceIds: string[];
};

/** Profissionais do negócio, em ordem estável de nome (inclui inativos). */
export async function listarStaff(userId: string, businessId: string, sql?: Sql): Promise<StaffDoPainel[]> {
  return withOwner(
    userId,
    (tx) => tx<StaffDoPainel[]>`
      select id, name, email, active, photo_key
      from public.staff
      where business_id = ${businessId}::uuid
      order by name, id`,
    sql,
  );
}

/** Dados da tela de profissionais: profissionais, serviços do negócio e os vínculos entre eles. */
export async function listarProfissionaisEVinculos(
  userId: string,
  businessId: string,
  sql?: Sql,
): Promise<{ staff: StaffDoPainel[]; services: ServicoResumo[]; vinculos: VinculoStaffServico[] }> {
  return withOwner(
    userId,
    async (tx) => {
      const staff = await tx<StaffDoPainel[]>`
        select id, name, email, active, photo_key from public.staff
        where business_id = ${businessId}::uuid order by name`;
      const services = await tx<ServicoResumo[]>`
        select id, name, active from public.services
        where business_id = ${businessId}::uuid order by name`;
      const vinculos = await tx<VinculoStaffServico[]>`
        select sts.staff_id, sts.service_id
        from public.staff_services sts
        join public.staff s on s.id = sts.staff_id
        where s.business_id = ${businessId}::uuid`;
      return { staff, services, vinculos };
    },
    sql,
  );
}

/** Cria o profissional e seus vínculos, numa transação. */
export async function criarProfissional(
  userId: string,
  businessId: string,
  dados: DadosProfissional,
  sql?: Sql,
): Promise<{ id: string }> {
  return withOwner(
    userId,
    async (tx) => {
      const [linha] = await tx<{ id: string }[]>`
        insert into public.staff (business_id, name, email, active)
        values (${businessId}::uuid, ${dados.name}, ${dados.email}, ${dados.active})
        returning id`;
      await substituirVinculos(tx, linha.id, dados.serviceIds);
      return linha;
    },
    sql,
  );
}

/** Atualiza o profissional e substitui os vínculos. Devolve false se não é do dono. */
export async function atualizarProfissional(
  userId: string,
  id: string,
  dados: DadosProfissional,
  sql?: Sql,
): Promise<boolean> {
  return withOwner(
    userId,
    async (tx) => {
      const linhas = await tx<{ id: string }[]>`
        update public.staff
           set name = ${dados.name}, email = ${dados.email}, active = ${dados.active}
         where id = ${id}::uuid
         returning id`;
      if (linhas.length === 0) return false;
      await substituirVinculos(tx, id, dados.serviceIds);
      return true;
    },
    sql,
  );
}

/** Apaga o profissional. Com reservas, a FK lança 23503. Devolve false se não é do dono. */
export async function excluirProfissional(userId: string, id: string, sql?: Sql): Promise<boolean> {
  const linhas = await withOwner(
    userId,
    (tx) => tx<{ id: string }[]>`delete from public.staff where id = ${id}::uuid returning id`,
    sql,
  );
  return linhas.length > 0;
}

/** Troca os vínculos do profissional. A RLS recusa serviço de outro negócio. */
async function substituirVinculos(tx: Tx, staffId: string, serviceIds: string[]): Promise<void> {
  await tx`delete from public.staff_services where staff_id = ${staffId}::uuid`;
  if (serviceIds.length === 0) return;
  await tx`
    insert into public.staff_services (staff_id, service_id)
    select ${staffId}::uuid, sid from unnest(${serviceIds}::uuid[]) as sid`;
}
