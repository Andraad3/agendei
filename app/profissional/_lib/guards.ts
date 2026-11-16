import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { buscarVinculoDoProfissional, type VinculoProfissional } from "@/lib/profissional/vinculo";

/**
 * Exige login e vínculo de profissional. Sem login: /login. Conta sem vínculo: /painel (que leva
 * ao painel do dono, ou ao onboarding). A verificação definitiva é aqui e em cada action.
 */
export const requireStaff = cache(async (): Promise<{
  userId: string;
  email: string;
  vinculo: VinculoProfissional;
}> => {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const vinculo = await buscarVinculoDoProfissional(user.userId);
  if (!vinculo) redirect("/painel");
  return { userId: user.userId, email: user.email, vinculo };
});
