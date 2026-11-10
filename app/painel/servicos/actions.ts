"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireBusiness } from "../_lib/guards";
import { createClient } from "@/lib/supabase/server";
import { checkboxValue, formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { serviceSchema } from "@/lib/validation/services";

const FOREIGN_KEY_VIOLATION = "23503";

function fieldsFrom(formData: FormData) {
  return {
    name: formText(formData, "name"),
    durationMinutes: formText(formData, "durationMinutes"),
    price: formText(formData, "price"),
    active: checkboxValue(formData, "active"),
  };
}

export async function createService(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const business = await requireBusiness();
  const parsed = serviceSchema.safeParse(fieldsFrom(formData));
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("services").insert({
    business_id: business.id,
    name: parsed.data.name,
    duration_minutes: parsed.data.durationMinutes,
    price_cents: parsed.data.priceCents,
    active: parsed.data.active,
  });
  if (error) return { ok: false, message: "Não foi possível salvar o serviço." };
  revalidatePath("/painel/servicos");
  return { ok: true, message: "Serviço criado." };
}

export async function updateService(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireBusiness();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Serviço inválido." };
  const parsed = serviceSchema.safeParse(fieldsFrom(formData));
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update({
      name: parsed.data.name,
      duration_minutes: parsed.data.durationMinutes,
      price_cents: parsed.data.priceCents,
      active: parsed.data.active,
    })
    .eq("id", id.data);
  if (error) return { ok: false, message: "Não foi possível salvar o serviço." };
  revalidatePath("/painel/servicos");
  return { ok: true, message: "Alterações salvas." };
}

export async function deleteService(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireBusiness();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Serviço inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("services").delete().eq("id", id.data);
  if (error) {
    if (error.code === FOREIGN_KEY_VIOLATION) {
      return {
        ok: false,
        message: "Este serviço já tem reservas. Desative-o em vez de excluir.",
      };
    }
    return { ok: false, message: "Não foi possível excluir o serviço." };
  }
  revalidatePath("/painel/servicos");
  return { ok: true, message: "Serviço excluído." };
}
