"use server";

import { z } from "zod";
import { requireNegocio } from "../_lib/guards";
import { desfazerFalta, marcarFalta, type MotivoFalta } from "@/lib/painel/faltas";

/** Resultado de marcar ou desfazer falta, para a mensagem na agenda. */
export type ResultadoAcaoFalta = { ok: true; message: string } | { ok: false; message: string };

const MENSAGEM_PADRAO = "Não foi possível atualizar a reserva. Tente de novo.";

const MENSAGENS: Record<MotivoFalta | "desconhecido", string> = {
  not_found: "Reserva não encontrada.",
  not_started_or_not_confirmed: "Só dá para marcar falta numa reserva confirmada que já começou.",
  not_no_show: "Esta reserva não está marcada como falta.",
  slot_taken: "Outra reserva ocupou este horário. A falta continua marcada.",
  desconhecido: MENSAGEM_PADRAO,
};

/** Marca falta numa reserva já iniciada do negócio do dono (ver lib/painel/faltas.ts). */
export async function marcarFaltaDaReserva(reservaId: string): Promise<ResultadoAcaoFalta> {
  const { userId } = await requireNegocio();
  const id = z.uuid().safeParse(reservaId);
  if (!id.success) return { ok: false, message: MENSAGEM_PADRAO };
  const resultado = await marcarFalta(userId, id.data);
  if (resultado.ok) return { ok: true, message: "Falta marcada." };
  return { ok: false, message: MENSAGENS[resultado.motivo] };
}

/** Desfaz uma falta: a reserva volta a confirmada, se o horário ainda estiver livre. */
export async function desfazerFaltaDaReserva(reservaId: string): Promise<ResultadoAcaoFalta> {
  const { userId } = await requireNegocio();
  const id = z.uuid().safeParse(reservaId);
  if (!id.success) return { ok: false, message: MENSAGEM_PADRAO };
  const resultado = await desfazerFalta(userId, id.data);
  if (resultado.ok) return { ok: true, message: "Falta desfeita. A reserva voltou a ficar confirmada." };
  return { ok: false, message: MENSAGENS[resultado.motivo] };
}
