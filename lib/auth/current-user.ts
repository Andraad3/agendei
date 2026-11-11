import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import {
  SESSION_COOKIE,
  createSession,
  destroySession,
  getSessionUser,
  type SessionUser,
} from "@/lib/auth/session";

/**
 * Cola entre a sessão (lib/auth/session.ts) e os cookies do Next.
 * Compartilhado pelas fases P1a (painel/login) e P1c (stream da agenda): não duplique.
 */

/** Usuário da sessão do cookie, ou null. Uma consulta por request (React `cache`). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  await connection();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE.name)?.value;
  if (!token) return null;
  return getSessionUser(token);
});

/** Usuário logado ou redireciona para /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Cria a sessão e grava o cookie. Só em Server Actions e Route Handlers
 * (Server Components não podem escrever cookies).
 */
export async function signIn(userId: string): Promise<void> {
  const { token, expiresAt } = await createSession(userId);
  const jar = await cookies();
  jar.set(SESSION_COOKIE.name, token, { ...SESSION_COOKIE.options, expires: expiresAt });
}

/** Apaga a sessão no banco e o cookie. Só em Server Actions e Route Handlers. */
export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE.name)?.value;
  if (token) await destroySession(token);
  jar.delete(SESSION_COOKIE.name);
}
