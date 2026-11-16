/** Horário semanal do próprio profissional (working_hours), só leitura. Consultas em `withStaff`. */
import { withStaff, type Sql } from "@/lib/db/client";

/** Faixa como vem do banco: `time` chega como "09:00:00". */
export type FaixaDoProfissional = { weekday: number; start_time: string; end_time: string };

export async function listarHorariosDoProfissional(userId: string, sql?: Sql): Promise<FaixaDoProfissional[]> {
  return withStaff(
    userId,
    (tx) => tx<FaixaDoProfissional[]>`
      select weekday, start_time, end_time
      from public.working_hours
      where staff_id = app.current_staff_id()
      order by weekday, start_time`,
    sql,
  );
}
