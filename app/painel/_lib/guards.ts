import "server-only";
import { redirect } from "next/navigation";
import { getOwner, getOwnerBusiness } from "./session";

/** Exige login e negócio. Sem login: /login. Sem negócio: onboarding. */
export async function requireBusiness() {
  const owner = await getOwner();
  if (!owner) redirect("/login");
  const business = await getOwnerBusiness();
  if (!business) redirect("/painel/onboarding");
  return business;
}

/** Exige só o login (usado no onboarding). */
export async function requireOwner() {
  const owner = await getOwner();
  if (!owner) redirect("/login");
  return owner;
}
