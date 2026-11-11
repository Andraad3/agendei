/** Horário semanal de funcionamento por profissional (working_hours). Consultas em `withOwner`. */
import { withOwner, type Sql } from "@/lib/db/client";

/** Faixa como vem do banco: `time` chega como "09:00:00". */
export type FaixaDoBanco = { weekday: number; start_time: string; end_time: string };

export type FaixaHorario = { weekday: number; start: string; end: string };

export async function listarHorarios(userId: string, staffId: string, sql?: Sql): Promise<FaixaDoBanco[]> {
  return withOwner(
    userId,
    (tx) => tx<FaixaDoBanco[]>`
      select weekday, start_time, end_time
      from public.working_hours
      where staff_id = ${staffId}::uuid
      order by weekday, start_time`,
    sql,
  );
}

/**
 * Substitui o horário do profissional. Devolve false se o profissional não é deste negócio
 * do dono. As faixas já vêm validadas (lib/validation/working-hours.ts).
 */
export async function salvarHorarios(
  userId: string,
  businessId: string,
  staffId: string,
  faixas: FaixaHorario[],
  sql?: Sql,
): Promise<boolean> {
  return withOwner(
    userId,
    async (tx) => {
      const [staff] = await tx<{ id: string }[]>`
        select id from public.staff
        where id = ${staffId}::uuid and business_id = ${businessId}::uuid`;
      if (!staff) return false;

      await tx`delete from public.working_hours where staff_id = ${staffId}::uuid`;
      if (faixas.length > 0) {
        await tx`
          insert into public.working_hours (staff_id, weekday, start_time, end_time)
          select ${staffId}::uuid, w::smallint, s::time, e::time
          from unnest(
            ${faixas.map((f) => f.weekday)}::int[],
            ${faixas.map((f) => f.start)}::text[],
            ${faixas.map((f) => f.end)}::text[]
          ) as t(w, s, e)`;
      }
      return true;
    },
    sql,
  );
}
