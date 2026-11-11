"use server";

import { revalidatePath } from "next/cache";
import { requireNegocio } from "../_lib/guards";
import { formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { businessSettingsSchema } from "@/lib/validation/business";
import { atualizarNegocio } from "@/lib/painel/negocio";
import { businessProfileSchema } from "@/lib/validation/business-profile";

export async function updateBusinessSettings(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const parsed = businessSettingsSchema.safeParse({
    name: formText(formData, "name"),
    timezone: formText(formData, "timezone"),
    minNoticeMinutes: formText(formData, "minNoticeMinutes"),
    bufferMinutes: formText(formData, "bufferMinutes"),
    cancelNoticeMinutes: formText(formData, "cancelNoticeMinutes"),
    bio: formText(formData, "bio"),
    whatsapp: formText(formData, "whatsapp"),
    instagram: formText(formData, "instagram"),
    address: formText(formData, "address"),
    accentColor: formText(formData, "accentColor"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const input = parsed.data;
  const profile = businessProfileSchema.safeParse({
    bio: input.bio,
    whatsapp: input.whatsapp,
    instagram: input.instagram,
    address: input.address,
    accentColor: input.accentColor,
  });
  if (!profile.success) {
    return { ok: false, message: "Revise os campos do perfil público.", fieldErrors: toFieldErrors(profile.error) };
  }

  try {
    const achou = await atualizarNegocio(userId, business.id, {
      name: input.name,
      timezone: input.timezone,
      minNoticeMinutes: input.minNoticeMinutes,
      bufferMinutes: input.bufferMinutes,
      cancelNoticeMinutes: input.cancelNoticeMinutes,
      ...profile.data,
    });
    if (!achou) return { ok: false, message: "Negócio não encontrado." };
  } catch {
    return { ok: false, message: "Não foi possível salvar as configurações." };
  }

  revalidatePath("/painel", "layout");
  return { ok: true, message: "Configurações salvas." };
}
