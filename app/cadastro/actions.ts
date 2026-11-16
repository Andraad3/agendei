"use server";

import { redirect } from "next/navigation";
import { criarConta, EmailJaCadastrado } from "@/lib/auth/accounts";
import { signIn } from "@/lib/auth/current-user";
import { formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { cadastroFormSchema } from "@/lib/validation/auth";
import { verificarLimite } from "@/app/login/limites";
import { destinoDepoisDoLogin } from "@/lib/profissional/destino";

/** Cria a conta, entra e segue o destino do papel (conta nova: o onboarding do negócio). */
export async function criarContaComSenha(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = cadastroFormSchema.safeParse({
    email: formText(formData, "email"),
    senha: formText(formData, "senha"),
    confirmacao: formText(formData, "confirmacao"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const { email, senha } = parsed.data;

  const bloqueado = await verificarLimite("cadastro", email);
  if (bloqueado) return { ok: false, message: bloqueado };

  let id: string;
  try {
    ({ id } = await criarConta(email, senha));
  } catch (err) {
    if (err instanceof EmailJaCadastrado) {
      return {
        ok: false,
        message: "Já existe uma conta com este e-mail.",
        fieldErrors: { email: "Já existe uma conta com este e-mail. Entre com sua senha." },
      };
    }
    throw err;
  }

  await signIn(id);
  redirect(await destinoDepoisDoLogin(id));
}
