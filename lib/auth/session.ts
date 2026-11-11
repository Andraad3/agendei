import { createHash, randomBytes } from "node:crypto";
import { withAnon, type Sql } from "@/lib/db/client";

/**
 * Sessões do painel (fase P0). O cookie carrega um token aleatório; o banco guarda só o
 * sha256 dele (db/migrations/0006_auth.sql). Quem vaza o banco não consegue montar cookies.
 *
 * Este módulo não usa next/headers: a cola com cookies é feita nas fases P1.
 */

/** Nome e opções do cookie de sessão. */
export const SESSION_COOKIE = {
  name: "agendei_session",
  options: {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  },
} as const;

/** Validade de 30 dias, com renovação deslizante (ver app.get_session_user). */
export const SESSION_TTL_DIAS = 30;
const SESSION_TTL_MS = SESSION_TTL_DIAS * 24 * 60 * 60 * 1000;

/** Token de 32 bytes em base64url (43 caracteres, sem padding). */
const TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/;

export type SessionUser = { userId: string; email: string; expiresAt: Date };

/** Gera um token novo. */
export function gerarToken(): string {
  return randomBytes(32).toString("base64url");
}

/** O que vai para o banco: sha256 do token (32 bytes). */
export function hashToken(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}

/** Forma do token. Token malformado nem chega ao banco. */
export function tokenValido(token: string): boolean {
  return TOKEN_REGEX.test(token);
}

/** Cria a sessão de um usuário e devolve o token para o cookie (o banco só guarda o hash). */
export async function createSession(userId: string, sql?: Sql): Promise<{ token: string; expiresAt: Date }> {
  const token = gerarToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await withAnon(
    (tx) => tx`select app.create_session(${userId}::uuid, ${hashToken(token)}::bytea, ${expiresAt}::timestamptz)`,
    sql,
  );
  return { token, expiresAt };
}

/** Quem é o dono desta sessão, ou `null` se o token não existe, expirou ou é malformado. */
export async function getSessionUser(token: string, sql?: Sql): Promise<SessionUser | null> {
  if (!tokenValido(token)) return null;
  const rows = await withAnon(
    (tx) => tx<{ user_id: string; email: string; expires_at: Date }[]>`
      select user_id, email, expires_at from app.get_session_user(${hashToken(token)}::bytea)`,
    sql,
  );
  const linha = rows[0];
  if (!linha) return null;
  return { userId: linha.user_id, email: linha.email, expiresAt: linha.expires_at };
}

/** Logout: apaga a sessão. Token desconhecido não é erro. */
export async function destroySession(token: string, sql?: Sql): Promise<void> {
  if (!tokenValido(token)) return;
  await withAnon((tx) => tx`select app.delete_session(${hashToken(token)}::bytea)`, sql);
}
