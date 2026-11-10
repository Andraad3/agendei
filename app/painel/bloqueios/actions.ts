"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireBusiness } from "../_lib/guards";
import { createClient } from "@/lib/supabase/server";
import { formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { makeTimeOffSchema } from "@/lib/validation/time-off";

/** Cria um bloqueio. Início e fim vêm em hora local do negócio e viram UTC aqui. */
export async function createTimeOff(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const business = await requireBusiness();
  const staffId = z.uuid().safeParse(formText(formData, "staffId"));
  if (!staffId.success) return { ok: false, message: "Profissional inválido." };

  const parsed = makeTimeOffSchema(business.timezone).safeParse({
    startsAt: formText(formData, "startsAt"),
    endsAt: formText(formData, "endsAt"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("time_off").insert({
    staff_id: staffId.data,
    period: `[${parsed.data.start.toISOString()},${parsed.data.end.toISOString()})`,
  });
  if (error) return { ok: false, message: "Não foi possível salvar o bloqueio." };

  revalidatePath("/painel/bloqueios");
  return { ok: true, message: "Bloqueio criado." };
}

export async function deleteTimeOff(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireBusiness();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Bloqueio inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("time_off").delete().eq("id", id.data);
  if (error) return { ok: false, message: "Não foi possível remover o bloqueio." };
  revalidatePath("/painel/bloqueios");
  return { ok: true, message: "Bloqueio removido." };
}
