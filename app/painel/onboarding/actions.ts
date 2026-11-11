"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { checkboxValue, formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { onboardingSchema } from "@/lib/validation/business";
import { criarNegocio, DonoJaTemNegocio, SlugEmUso } from "@/lib/painel/negocio";
import { getOwner, getOwnerBusiness } from "../_lib/session";

/** Cria o negócio do dono logado e, se marcado, o próprio dono como primeiro profissional. */
export async function createBusiness(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const owner = await getOwner();
  if (!owner) redirect("/login");

  if (await getOwnerBusiness()) redirect("/painel");

  const parsed = onboardingSchema.safeParse({
    name: formText(formData, "name"),
    slug: formText(formData, "slug"),
    timezone: formText(formData, "timezone"),
    createOwnerAsStaff: checkboxValue(formData, "createOwnerAsStaff"),
    ownerName: formText(formData, "ownerName"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const input = parsed.data;

  try {
    await criarNegocio(owner.userId, {
      name: input.name,
      slug: input.slug,
      timezone: input.timezone,
      profissionalDono: input.createOwnerAsStaff
        ? { nome: input.ownerName, email: owner.email }
        : undefined,
    });
  } catch (err) {
    if (err instanceof SlugEmUso) {
      return {
        ok: false,
        message: "Revise os campos destacados.",
        fieldErrors: { slug: "Este endereço já está em uso. Escolha outro." },
      };
    }
    if (err instanceof DonoJaTemNegocio) redirect("/painel");
    return { ok: false, message: "Não foi possível criar o negócio. Tente de novo." };
  }

  revalidatePath("/painel", "layout");
  redirect("/painel/agenda");
}
