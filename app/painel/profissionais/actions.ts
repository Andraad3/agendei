"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireNegocio } from "../_lib/guards";
import { checkboxValue, formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { staffSchema } from "@/lib/validation/staff";
import { atualizarProfissional, criarProfissional, excluirProfissional } from "@/lib/painel/profissionais";
import { pgCode } from "@/lib/db/client";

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
  const { userId, business } = await requireNegocio();
  const parsed = staffSchema.safeParse(fieldsFrom(formData));
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  try {
    await criarProfissional(userId, business.id, parsed.data);
  } catch {
    return { ok: false, message: "Não foi possível salvar o profissional." };
  }
  revalidatePath("/painel/profissionais");
  return { ok: true, message: "Profissional criado." };
}

export async function updateStaff(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId } = await requireNegocio();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Profissional inválido." };
  const parsed = staffSchema.safeParse(fieldsFrom(formData));
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  try {
    const achou = await atualizarProfissional(userId, id.data, parsed.data);
    if (!achou) return { ok: false, message: "Profissional não encontrado." };
  } catch {
    return { ok: false, message: "Não foi possível salvar o profissional." };
  }
  revalidatePath("/painel/profissionais");
  return { ok: true, message: "Alterações salvas." };
}

export async function deleteStaff(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId } = await requireNegocio();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Profissional inválido." };
  try {
    const achou = await excluirProfissional(userId, id.data);
    if (!achou) return { ok: false, message: "Profissional não encontrado." };
  } catch (err) {
    if (pgCode(err) === FOREIGN_KEY_VIOLATION) {
      return { ok: false, message: "Este profissional já tem reservas. Desative-o em vez de excluir." };
    }
    return { ok: false, message: "Não foi possível excluir o profissional." };
  }
  revalidatePath("/painel/profissionais");
  return { ok: true, message: "Profissional excluído." };
}
