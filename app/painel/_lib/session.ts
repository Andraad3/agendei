import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import type { SessionUser } from "@/lib/auth/session";
import { buscarNegocioDoDono } from "@/lib/painel/negocio";

/** Usuário logado (dono) ou null. Validado no banco pela sessão do cookie. */
export const getOwner = cache(async (): Promise<SessionUser | null> => {
  // A validação da sessão usa o relógio: só faz sentido em request time.
  await connection();
  return getCurrentUser();
});

/**
 * Negócio do dono logado (MVP: um por dono), lido com `withOwner` (RLS). Devolve null quando o
 * dono ainda não fez o onboarding.
 */
export const getOwnerBusiness = cache(async () => {
  await connection();
  const owner = await getOwner();
  if (!owner) return null;
  return buscarNegocioDoDono(owner.userId);
});

export type OwnerBusiness = NonNullable<Awaited<ReturnType<typeof getOwnerBusiness>>>;
