"use server";

import { revalidatePath } from "next/cache";
import { requireNegocio } from "../_lib/guards";
import { formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { businessSettingsSchema } from "@/lib/validation/business";
import { atualizarNegocio } from "@/lib/painel/negocio";

export async function updateBusinessSettings(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const parsed = businessSettingsSchema.safeParse({
    name: formText(formData, "name"),
    timezone: formText(formData, "timezone"),
    minNoticeMinutes: formText(formData, "minNoticeMinutes"),
    bufferMinutes: formText(formData, "bufferMinutes"),
    cancelNoticeMinutes: formText(formData, "cancelNoticeMinutes"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const input = parsed.data;

  try {
    const achou = await atualizarNegocio(userId, business.id, {
      name: input.name,
      timezone: input.timezone,
      minNoticeMinutes: input.minNoticeMinutes,
      bufferMinutes: input.bufferMinutes,
      cancelNoticeMinutes: input.cancelNoticeMinutes,
    });
    if (!achou) return { ok: false, message: "Negócio não encontrado." };
  } catch {
    return { ok: false, message: "Não foi possível salvar as configurações." };
  }

  revalidatePath("/painel", "layout");
  return { ok: true, message: "Configurações salvas." };
}
