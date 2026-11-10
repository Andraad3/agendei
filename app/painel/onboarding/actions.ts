"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { checkboxValue, formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { onboardingSchema } from "@/lib/validation/business";
import { getOwner, getOwnerBusiness } from "../_lib/session";

const UNIQUE_VIOLATION = "23505";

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

  const supabase = await createClient();
  const { data: business, error } = await supabase
    .from("businesses")
    .insert({
      owner_id: owner.id,
      name: input.name,
      slug: input.slug,
      timezone: input.timezone,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === UNIQUE_VIOLATION) {
      return {
        ok: false,
        message: "Revise os campos destacados.",
        fieldErrors: { slug: "Este endereço já está em uso. Escolha outro." },
      };
    }
    return { ok: false, message: "Não foi possível criar o negócio. Tente de novo." };
  }

  if (input.createOwnerAsStaff) {
    const { error: staffError } = await supabase.from("staff").insert({
      business_id: business.id,
      name: input.ownerName,
      email: owner.email ?? null,
      active: true,
    });
    if (staffError) {
      // O negócio já existe; o dono cadastra a própria agenda na tela de profissionais.
      revalidatePath("/painel", "layout");
      redirect("/painel/profissionais");
    }
  }

  revalidatePath("/painel", "layout");
  redirect("/painel/agenda");
}
