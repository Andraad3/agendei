"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireNegocio } from "../_lib/guards";
import { checkboxValue, formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { serviceSchema } from "@/lib/validation/services";
import { atualizarServico, criarServico, excluirServico } from "@/lib/painel/servicos";
import { pgCode } from "@/lib/db/client";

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
  const { userId, business } = await requireNegocio();
  const parsed = serviceSchema.safeParse(fieldsFrom(formData));
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  try {
    await criarServico(userId, business.id, {
      name: parsed.data.name,
      durationMinutes: parsed.data.durationMinutes,
      priceCents: parsed.data.priceCents,
      active: parsed.data.active,
    });
  } catch {
    return { ok: false, message: "Não foi possível salvar o serviço." };
  }
  revalidatePath("/painel/servicos");
  return { ok: true, message: "Serviço criado." };
}

export async function updateService(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId } = await requireNegocio();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Serviço inválido." };
  const parsed = serviceSchema.safeParse(fieldsFrom(formData));
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  try {
    const achou = await atualizarServico(userId, id.data, {
      name: parsed.data.name,
      durationMinutes: parsed.data.durationMinutes,
      priceCents: parsed.data.priceCents,
      active: parsed.data.active,
    });
    if (!achou) return { ok: false, message: "Serviço não encontrado." };
  } catch {
    return { ok: false, message: "Não foi possível salvar o serviço." };
  }
  revalidatePath("/painel/servicos");
  return { ok: true, message: "Alterações salvas." };
}

export async function deleteService(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId } = await requireNegocio();
  const id = z.uuid().safeParse(formText(formData, "id"));
  if (!id.success) return { ok: false, message: "Serviço inválido." };
  try {
    const achou = await excluirServico(userId, id.data);
    if (!achou) return { ok: false, message: "Serviço não encontrado." };
  } catch (err) {
    if (pgCode(err) === FOREIGN_KEY_VIOLATION) {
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
