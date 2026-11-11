/** Bloqueios pontuais (time_off: folga, almoço, férias). Consultas em `withOwner`. */
import { withOwner, type Sql } from "@/lib/db/client";

export type BloqueioDoBanco = { id: string; period: string };

export async function listarBloqueios(userId: string, staffId: string, sql?: Sql): Promise<BloqueioDoBanco[]> {
  return withOwner(
    userId,
    (tx) => tx<BloqueioDoBanco[]>`
      select id, period::text as period
      from public.time_off
      where staff_id = ${staffId}::uuid`,
    sql,
  );
}

/** Cria o bloqueio `[inicio, fim)`. Devolve false se o profissional não é do dono (RLS). */
export async function criarBloqueio(
  userId: string,
  staffId: string,
  inicio: Date,
  fim: Date,
  sql?: Sql,
): Promise<boolean> {
  const linhas = await withOwner(
    userId,
    (tx) => tx<{ id: string }[]>`
      insert into public.time_off (staff_id, period)
      select s.id, tstzrange(${inicio}::timestamptz, ${fim}::timestamptz, '[)')
      from public.staff s
      where s.id = ${staffId}::uuid
      returning id`,
    sql,
  );
  return linhas.length > 0;
}

export async function excluirBloqueio(userId: string, id: string, sql?: Sql): Promise<boolean> {
  const linhas = await withOwner(
    userId,
    (tx) => tx<{ id: string }[]>`delete from public.time_off where id = ${id}::uuid returning id`,
    sql,
  );
  return linhas.length > 0;
}
