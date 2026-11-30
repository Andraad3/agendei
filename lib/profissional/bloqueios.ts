/**
 * Bloqueios do próprio profissional (time_off). Consultas em `withStaff`: a RLS limita a leitura,
 * a inclusão e a exclusão aos bloqueios da conta. Não há update (o papel não tem o grant).
 */
import { withStaff, type Sql } from "@/lib/db/client";
import type { InstantRange } from "@/lib/agenda-realtime";

export type BloqueioDoProfissional = { id: string; period: string };

export async function listarBloqueiosDoProfissional(userId: string, sql?: Sql, range?: InstantRange): Promise<BloqueioDoProfissional[]> {
  return withStaff(
    userId,
    (tx) => tx<BloqueioDoProfissional[]>`
      select id, period::text as period
      from public.time_off
      where staff_id = app.current_staff_id()
      ${range ? tx`and period && tstzrange(${range.from}::timestamptz, ${range.to}::timestamptz, '[)')` : tx``}`,
    sql,
  );
}

/**
 * Cria o bloqueio `[inicio, fim)` para o profissional da conta. Devolve false se a conta não é
 * um profissional ativo (o insert não encontra a linha do staff).
 */
export async function criarBloqueioDoProfissional(
  userId: string,
  inicio: Date,
  fim: Date,
  sql?: Sql,
): Promise<boolean> {
  const linhas = await withStaff(
    userId,
    (tx) => tx<{ id: string }[]>`
      insert into public.time_off (staff_id, period)
      select s.id, tstzrange(${inicio}::timestamptz, ${fim}::timestamptz, '[)')
      from public.staff s
      where s.id = app.current_staff_id()
      returning id`,
    sql,
  );
  return linhas.length > 0;
}

/** Apaga um bloqueio do próprio profissional. Devolve false se não existe ou não é dele. */
export async function excluirBloqueioDoProfissional(userId: string, id: string, sql?: Sql): Promise<boolean> {
  const linhas = await withStaff(
    userId,
    (tx) => tx<{ id: string }[]>`delete from public.time_off where id = ${id}::uuid returning id`,
    sql,
  );
  return linhas.length > 0;
}
