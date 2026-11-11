"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireNegocio } from "../_lib/guards";
import { formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { makeTimeOffSchema } from "@/lib/validation/time-off";
import { criarBloqueio, excluirBloqueio } from "@/lib/painel/bloqueios";

/** Cria um bloqueio. Início e fim vêm em hora local do negócio e viram UTC aqui. */
export async function createTimeOff(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const staffId = z.uuid().safeParse(formText(formData, "staffId"));
  if (!staffId.success) return { ok: false, message: "Profissional inválido." };

  const parsed = makeTimeOffSchema(business.timezone).safeParse({
    startsAt: formText(formData, "startsAt"),
    endsAt: formText(formData, "endsAt"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }

  try {
    const achou = await criarBloqueio(userId, staffId.data, parsed.data.start, parsed.data.end);
    if (!achou) return { ok: false, message: "Profissional não encontrado." };
  } catch {
    return { ok: false, message: "Não foi possível salvar o bloqueio." };
  }

  revalidatePath("/painel/bloqueios");
  return { ok: true, message: "Bloqueio criado." };
}

export async function deleteTimeOff(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId } = await requireNegocio();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Bloqueio inválido." };
  try {
    const achou = await excluirBloqueio(userId, id.data);
    if (!achou) return { ok: false, message: "Bloqueio não encontrado." };
  } catch {
    return { ok: false, message: "Não foi possível remover o bloqueio." };
  }
  revalidatePath("/painel/bloqueios");
  return { ok: true, message: "Bloqueio removido." };
}
