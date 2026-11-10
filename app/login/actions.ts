"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/validation/common";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Informe um e-mail válido"));

/** Envia o magic link (OTP por e-mail). O link volta para /auth/callback (PKCE). */
export async function requestMagicLink(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { ok: false, fieldErrors: { email: parsed.error.issues[0]?.message ?? "E-mail inválido" } };
  }

  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const proto = requestHeaders.get("x-forwarded-proto") ?? "http";
  const origin = requestHeaders.get("origin") ?? `${proto}://${host}`;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });

  if (error) {
    return { ok: false, message: "Não foi possível enviar o link agora. Tente de novo em instantes." };
  }

  return {
    ok: true,
    message: `Enviamos um link de acesso para ${parsed.data}. Abra o e-mail e clique no link.`,
  };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/**
 * Entra com a conta de demonstração (DEMO_OWNER_EMAIL / DEMO_OWNER_PASSWORD, só no servidor).
 * A senha nunca vai para o cliente: o formulário só envia a action, sem campos.
 */
export async function entrarComContaDemo() {
  const email = process.env.DEMO_OWNER_EMAIL;
  const password = process.env.DEMO_OWNER_PASSWORD;
  if (!email || !password) {
    redirect("/login");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    redirect("/login?erro=demo");
  }
  redirect("/painel/agenda");
}
