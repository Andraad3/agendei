/**
 * Faltas na agenda (E5): marcar e desfazer. Rodam em `withOwner`; as regras ficam no banco
 * (public.marcar_falta e public.desfazer_falta, db/migrations/0013_analytics.sql) e aqui só se
 * traduz o código de erro (hint) para uma mensagem.
 *
 * Marcar falta: só reserva confirmada que já começou (lower(period) <= now()).
 * Desfazer falta: só reserva com status no_show; volta a confirmed, e pode dar slot_taken se
 * outra reserva ocupou o horário nesse meio-tempo.
 */
import { pgHint, withOwner, type Sql } from "@/lib/db/client";

export type MotivoFalta =
  | "not_found"
  | "not_started_or_not_confirmed"
  | "not_no_show"
  | "slot_taken";

export type ResultadoFalta = { ok: true; status: "no_show" | "confirmed" } | { ok: false; motivo: MotivoFalta | "desconhecido" };

const MOTIVOS: readonly string[] = ["not_found", "not_started_or_not_confirmed", "not_no_show", "slot_taken"];

function motivoDoErro(err: unknown): MotivoFalta | "desconhecido" {
  const hint = pgHint(err);
  if (hint && MOTIVOS.includes(hint)) return hint as MotivoFalta;
  return "desconhecido";
}

export async function marcarFalta(userId: string, reservaId: string, sql?: Sql): Promise<ResultadoFalta> {
  try {
    await withOwner(userId, (tx) => tx`select id from public.marcar_falta(${reservaId}::uuid)`, sql);
    return { ok: true, status: "no_show" };
  } catch (err) {
    return { ok: false, motivo: motivoDoErro(err) };
  }
}

export async function desfazerFalta(userId: string, reservaId: string, sql?: Sql): Promise<ResultadoFalta> {
  try {
    await withOwner(userId, (tx) => tx`select id from public.desfazer_falta(${reservaId}::uuid)`, sql);
    return { ok: true, status: "confirmed" };
  } catch (err) {
    return { ok: false, motivo: motivoDoErro(err) };
  }
}
