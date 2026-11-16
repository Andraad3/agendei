import "server-only";
import { redirect } from "next/navigation";
import { destinoSemNegocio } from "@/lib/profissional/destino";
import { getOwner, getOwnerBusiness } from "./session";

/**
 * Exige login e negócio. Sem login: /login. Sem negócio: onboarding.
 * A verificação definitiva é no servidor (aqui e em cada action); o proxy só checa o cookie.
 */
export async function requireBusiness() {
  const owner = await getOwner();
  if (!owner) redirect("/login");
  const business = await getOwnerBusiness();
  if (!business) redirect(await destinoSemNegocio(owner.userId));
  return business;
}

/** Exige só o login (usado no onboarding). */
export async function requireOwner() {
  const owner = await getOwner();
  if (!owner) redirect("/login");
  return owner;
}

/** Para as actions: dono e negócio juntos (o `userId` é o que `withOwner` precisa). */
export async function requireNegocio() {
  const owner = await getOwner();
  if (!owner) redirect("/login");
  const business = await getOwnerBusiness();
  if (!business) redirect(await destinoSemNegocio(owner.userId));
  return { userId: owner.userId, email: owner.email, business };
}
