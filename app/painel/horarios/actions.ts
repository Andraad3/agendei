"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireBusiness } from "../_lib/guards";
import { createClient } from "@/lib/supabase/server";
import { formText, type ActionState } from "@/lib/validation/common";
import { workingHoursFormSchema } from "@/lib/validation/working-hours";

/**
 * Substitui o horário semanal de um profissional. Valida no servidor (início < fim e
 * sem sobreposição no mesmo dia). O RLS garante que o profissional é do dono.
 */
export async function saveWorkingHours(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const business = await requireBusiness();
  const staffId = z.uuid().safeParse(formText(formData, "staffId"));
  if (!staffId.success) return { ok: false, message: "Profissional inválido." };

  const parsed = workingHoursFormSchema.safeParse(formText(formData, "hours"));
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Horários inválidos." };
  }

  const supabase = await createClient();
  const { data: staff } = await supabase
    .from("staff")
    .select("id")
    .eq("id", staffId.data)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!staff) return { ok: false, message: "Profissional não encontrado." };

  const { error: deleteError } = await supabase.from("working_hours").delete().eq("staff_id", staffId.data);
  if (deleteError) return { ok: false, message: "Não foi possível salvar os horários." };

  if (parsed.data.length > 0) {
    const { error } = await supabase.from("working_hours").insert(
      parsed.data.map((range) => ({
        staff_id: staffId.data,
        weekday: range.weekday,
        start_time: range.start,
        end_time: range.end,
      })),
    );
    if (error) return { ok: false, message: "Não foi possível salvar os horários." };
  }

  revalidatePath("/painel/horarios");
  return { ok: true, message: "Horários salvos." };
}
