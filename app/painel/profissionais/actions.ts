"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireBusiness } from "../_lib/guards";
import { createClient } from "@/lib/supabase/server";
import { checkboxValue, formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { staffSchema } from "@/lib/validation/staff";

const FOREIGN_KEY_VIOLATION = "23503";

function fieldsFrom(formData: FormData) {
  return {
    name: formText(formData, "name"),
    email: formText(formData, "email"),
    active: checkboxValue(formData, "active"),
    serviceIds: formData.getAll("serviceIds").filter((v): v is string => typeof v === "string"),
  };
}

export async function createStaff(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const business = await requireBusiness();
  const parsed = staffSchema.safeParse(fieldsFrom(formData));
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("staff")
    .insert({
      business_id: business.id,
      name: parsed.data.name,
      email: parsed.data.email,
      active: parsed.data.active,
    })
    .select("id")
    .single();
  if (error) return { ok: false, message: "Não foi possível salvar o profissional." };

  const linked = await setStaffServices(data.id, parsed.data.serviceIds);
  if (!linked) return { ok: false, message: "Profissional criado, mas os serviços não foram salvos." };

  revalidatePath("/painel/profissionais");
  return { ok: true, message: "Profissional criado." };
}

export async function updateStaff(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireBusiness();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Profissional inválido." };
  const parsed = staffSchema.safeParse(fieldsFrom(formData));
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("staff")
    .update({ name: parsed.data.name, email: parsed.data.email, active: parsed.data.active })
    .eq("id", id.data);
  if (error) return { ok: false, message: "Não foi possível salvar o profissional." };

  const linked = await setStaffServices(id.data, parsed.data.serviceIds);
  if (!linked) return { ok: false, message: "Os dados foram salvos, mas os serviços não." };

  revalidatePath("/painel/profissionais");
  return { ok: true, message: "Alterações salvas." };
}

export async function deleteStaff(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireBusiness();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Profissional inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("staff").delete().eq("id", id.data);
  if (error) {
    if (error.code === FOREIGN_KEY_VIOLATION) {
      return { ok: false, message: "Este profissional já tem reservas. Desative-o em vez de excluir." };
    }
    return { ok: false, message: "Não foi possível excluir o profissional." };
  }
  revalidatePath("/painel/profissionais");
  return { ok: true, message: "Profissional excluído." };
}

/** Substitui os vínculos staff_services do profissional. */
async function setStaffServices(staffId: string, serviceIds: string[]): Promise<boolean> {
  const supabase = await createClient();
  const { error: deleteError } = await supabase.from("staff_services").delete().eq("staff_id", staffId);
  if (deleteError) return false;
  if (serviceIds.length === 0) return true;
  const { error } = await supabase
    .from("staff_services")
    .insert(serviceIds.map((serviceId) => ({ staff_id: staffId, service_id: serviceId })));
  return !error;
}
