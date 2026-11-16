"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "../_lib/guards";
import { formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { makeTimeOffSchema } from "@/lib/validation/time-off";
import { criarBloqueioDoProfissional, excluirBloqueioDoProfissional } from "@/lib/profissional/bloqueios";

/** Cria um bloqueio do próprio profissional. Início e fim vêm em hora local do negócio. */
export async function criarBloqueio(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, vinculo } = await requireStaff();
  const parsed = makeTimeOffSchema(vinculo.timezone).safeParse({
    startsAt: formText(formData, "startsAt"),
    endsAt: formText(formData, "endsAt"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }

  try {
    const criado = await criarBloqueioDoProfissional(userId, parsed.data.start, parsed.data.end);
    if (!criado) return { ok: false, message: "Seu cadastro de profissional não está ativo." };
  } catch {
    return { ok: false, message: "Não foi possível salvar o bloqueio." };
  }

  revalidatePath("/profissional/bloqueios");
  return { ok: true, message: "Bloqueio criado." };
}

/** Remove um bloqueio do próprio profissional. Um id de outro profissional não é encontrado. */
export async function removerBloqueio(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId } = await requireStaff();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Bloqueio inválido." };
  try {
    const removido = await excluirBloqueioDoProfissional(userId, id.data);
    if (!removido) return { ok: false, message: "Bloqueio não encontrado." };
  } catch {
    return { ok: false, message: "Não foi possível remover o bloqueio." };
  }
  revalidatePath("/profissional/bloqueios");
  return { ok: true, message: "Bloqueio removido." };
}
