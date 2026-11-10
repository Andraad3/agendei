"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "../_lib/guards";
import { createClient } from "@/lib/supabase/server";
import { formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { businessSettingsSchema } from "@/lib/validation/business";

export async function updateBusinessSettings(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const business = await requireBusiness();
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

  const supabase = await createClient();
  const { error } = await supabase
    .from("businesses")
    .update({
      name: input.name,
      timezone: input.timezone,
      min_notice_minutes: input.minNoticeMinutes,
      buffer_minutes: input.bufferMinutes,
      cancel_notice_minutes: input.cancelNoticeMinutes,
    })
    .eq("id", business.id);
  if (error) return { ok: false, message: "Não foi possível salvar as configurações." };

  revalidatePath("/painel", "layout");
  return { ok: true, message: "Configurações salvas." };
}
