/**
 * Troca da key da foto no banco, pelo papel certo. Cada função roda numa transação (withOwner ou
 * withStaff) e faz o mesmo: trava a linha, grava a key nova (ou null para remover) e enfileira o
 * job `delete_object` com a key antiga, tudo junto. Se a transação falha, nada muda.
 *
 * Quem não tem permissão (outro negócio, colega, negócio de outro dono) não vê a linha: a função
 * devolve false e o chamador apaga a key nova.
 */
import { withOwner, withStaff, type Sql, type Tx } from "@/lib/db/client";

type LinhaComFoto = { photo_key: string | null };

async function trocarNaLinha(
  tx: Tx,
  buscarAtual: () => PromiseLike<LinhaComFoto[]>,
  gravarNova: () => PromiseLike<unknown>,
): Promise<boolean> {
  const [atual] = await buscarAtual();
  if (!atual) return false;
  await gravarNova();
  await tx`select app.enqueue_photo_delete(${atual.photo_key}::text)`;
  return true;
}

/** Foto/logo do negócio (dono). `novaKey` null remove a foto. */
export async function trocarFotoDoNegocio(
  userId: string,
  businessId: string,
  novaKey: string | null,
  sql?: Sql,
): Promise<boolean> {
  return withOwner(
    userId,
    (tx) =>
      trocarNaLinha(
        tx,
        () => tx<LinhaComFoto[]>`select photo_key from public.businesses where id = ${businessId}::uuid for update`,
        () => tx`update public.businesses set photo_key = ${novaKey}::text where id = ${businessId}::uuid`,
      ),
    sql,
  );
}

/** Foto de um profissional do negócio (dono). A RLS (staff_owner_all) limita às linhas do dono. */
export async function trocarFotoDoProfissional(
  userId: string,
  staffId: string,
  novaKey: string | null,
  sql?: Sql,
): Promise<boolean> {
  return withOwner(
    userId,
    (tx) =>
      trocarNaLinha(
        tx,
        () => tx<LinhaComFoto[]>`select photo_key from public.staff where id = ${staffId}::uuid for update`,
        () => tx`update public.staff set photo_key = ${novaKey}::text where id = ${staffId}::uuid`,
      ),
    sql,
  );
}

/** A própria foto do profissional logado (agendei_staff). Só a linha ligada à conta é visível. */
export async function trocarMinhaFoto(userId: string, novaKey: string | null, sql?: Sql): Promise<boolean> {
  return withStaff(
    userId,
    (tx) =>
      trocarNaLinha(
        tx,
        () => tx<LinhaComFoto[]>`select photo_key from public.staff where id = app.current_staff_id() for update`,
        () => tx`update public.staff set photo_key = ${novaKey}::text where id = app.current_staff_id()`,
      ),
    sql,
  );
}
