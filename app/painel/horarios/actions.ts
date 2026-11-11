"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireNegocio } from "../_lib/guards";
import { formText, type ActionState } from "@/lib/validation/common";
import { workingHoursFormSchema } from "@/lib/validation/working-hours";
import { salvarHorarios } from "@/lib/painel/horarios";

/**
 * Substitui o horário semanal de um profissional. Valida no servidor (início < fim e
 * sem sobreposição no mesmo dia). A consulta confere que o profissional é do negócio do dono.
 */
export async function saveWorkingHours(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const staffId = z.uuid().safeParse(formText(formData, "staffId"));
  if (!staffId.success) return { ok: false, message: "Profissional inválido." };

  const parsed = workingHoursFormSchema.safeParse(formText(formData, "hours"));
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Horários inválidos." };
  }

  try {
    const achou = await salvarHorarios(userId, business.id, staffId.data, parsed.data);
    if (!achou) return { ok: false, message: "Profissional não encontrado." };
  } catch {
    return { ok: false, message: "Não foi possível salvar os horários." };
  }

  revalidatePath("/painel/horarios");
  return { ok: true, message: "Horários salvos." };
}
