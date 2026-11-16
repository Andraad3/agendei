"use server";

import { redirect } from "next/navigation";
import { autenticar } from "@/lib/auth/accounts";
import { signIn, signOut } from "@/lib/auth/current-user";
import { loginSchema } from "@/lib/auth/validation";
import { destinoDepoisDoLogin } from "@/lib/profissional/destino";
import { formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { verificarLimite, zerarLimiteDoEmail } from "./limites";

const MENSAGEM_GENERICA = "E-mail ou senha incorretos.";

/** Entra com e-mail e senha. A mensagem de erro é a mesma para e-mail inexistente e senha errada. */
export async function entrarComSenha(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formText(formData, "email"),
    senha: formText(formData, "senha"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const { email, senha } = parsed.data;

  const bloqueado = await verificarLimite("login", email);
  if (bloqueado) return { ok: false, message: bloqueado };

  const usuario = await autenticar(email, senha);
  if (!usuario) return { ok: false, message: MENSAGEM_GENERICA };

  zerarLimiteDoEmail(email);
  await signIn(usuario.id);
  redirect(await destinoDepoisDoLogin(usuario.id));
}

/** Encerra a sessão e volta para o login. */
export async function sair(): Promise<void> {
  await signOut();
  redirect("/login");
}

/**
 * Entra com a conta de demonstração (DEMO_OWNER_EMAIL / DEMO_OWNER_PASSWORD, só no servidor).
 * A senha nunca vai para o cliente: o formulário só envia a action, sem campos. Não passa pelo
 * limite de tentativas: não recebe credencial de quem chama.
 */
export async function entrarComContaDemo(): Promise<void> {
  const email = process.env.DEMO_OWNER_EMAIL;
  const senha = process.env.DEMO_OWNER_PASSWORD;
  if (!email || !senha) redirect("/login");

  const usuario = await autenticar(email.trim().toLowerCase(), senha);
  if (!usuario) redirect("/login?erro=demo");

  await signIn(usuario.id);
  redirect("/painel/agenda");
}

/**
 * Entra com a conta de demonstração do profissional (DEMO_STAFF_EMAIL / DEMO_STAFF_PASSWORD, só
 * no servidor). Mesma regra da conta do dono: sem campos no formulário e sem limite de tentativas.
 */
export async function entrarComContaDemoDoProfissional(): Promise<void> {
  const email = process.env.DEMO_STAFF_EMAIL;
  const senha = process.env.DEMO_STAFF_PASSWORD;
  if (!email || !senha) redirect("/login");

  const usuario = await autenticar(email.trim().toLowerCase(), senha);
  if (!usuario) redirect("/login?erro=demo-profissional");

  await signIn(usuario.id);
  redirect("/profissional");
}
