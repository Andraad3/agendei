"use server";

import { redirect } from "next/navigation";
import { autenticar, criarConta, EmailJaCadastrado } from "@/lib/auth/accounts";
import { signIn } from "@/lib/auth/current-user";
import { senhaLoginSchema } from "@/lib/auth/validation";
import { cadastroFormSchema } from "@/lib/validation/auth";
import { formText, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { verificarLimite, zerarLimiteDoEmail } from "@/app/login/limites";
import { tokenDeConviteValido } from "@/lib/profissional/convite";
import { aceitarConvite, buscarConvite, type MotivoAceite } from "@/lib/profissional/convites";
import { destinoDepoisDoLogin } from "@/lib/profissional/destino";

const CONVITE_INVALIDO = "Este convite não vale mais. Ele pode ter expirado, já ter sido usado ou ter sido trocado por um link novo. Peça um novo link ao dono do negócio.";

const MENSAGEM_DO_MOTIVO: Record<MotivoAceite, string> = {
  invite_invalid: CONVITE_INVALIDO,
  email_mismatch: "O convite foi enviado para outro e-mail. Entre com a conta desse e-mail.",
  already_staff: "Esta conta já é profissional de outro negócio.",
  account_not_found: "Não encontramos a conta. Tente de novo.",
};

/**
 * Convite para uma conta nova: cria a conta com o e-mail do convite (que não pode ser trocado),
 * aceita e entra. O e-mail vem do próprio convite, nunca do formulário.
 */
export async function criarContaEAceitar(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const token = formText(formData, "token");
  const convite = tokenDeConviteValido(token) ? await buscarConvite(token) : null;
  if (!convite) return { ok: false, message: CONVITE_INVALIDO };
  if (convite.contaExiste) {
    return { ok: false, message: "Já existe uma conta com este e-mail. Digite a senha dela para aceitar." };
  }

  const parsed = cadastroFormSchema.safeParse({
    email: convite.email,
    senha: formText(formData, "senha"),
    confirmacao: formText(formData, "confirmacao"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Revise os campos destacados.", fieldErrors: toFieldErrors(parsed.error) };
  }

  const bloqueado = await verificarLimite("login", convite.email);
  if (bloqueado) return { ok: false, message: bloqueado };

  let userId: string;
  try {
    ({ id: userId } = await criarConta(convite.email, parsed.data.senha));
  } catch (err) {
    if (err instanceof EmailJaCadastrado) {
      return { ok: false, message: "Já existe uma conta com este e-mail. Digite a senha dela para aceitar." };
    }
    throw err;
  }

  const aceite = await aceitarConvite(token, userId);
  if (!aceite.ok) return { ok: false, message: MENSAGEM_DO_MOTIVO[aceite.motivo] };

  await signIn(userId);
  redirect(await destinoDepoisDoLogin(userId));
}

/**
 * Convite para uma conta que já existe: pede a senha dessa conta, autentica e aceita. O e-mail
 * vem do convite; a mensagem de senha errada não diz nada além disso.
 */
export async function entrarEAceitarConvite(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const token = formText(formData, "token");
  const convite = tokenDeConviteValido(token) ? await buscarConvite(token) : null;
  if (!convite) return { ok: false, message: CONVITE_INVALIDO };

  const parsed = senhaLoginSchema.safeParse(formText(formData, "senha"));
  if (!parsed.success) {
    return { ok: false, message: "Informe a senha da conta.", fieldErrors: { senha: "Informe a senha da conta." } };
  }

  const bloqueado = await verificarLimite("login", convite.email);
  if (bloqueado) return { ok: false, message: bloqueado };

  const usuario = await autenticar(convite.email, parsed.data);
  if (!usuario) return { ok: false, message: "Senha incorreta para esta conta." };

  const aceite = await aceitarConvite(token, usuario.id);
  if (!aceite.ok) return { ok: false, message: MENSAGEM_DO_MOTIVO[aceite.motivo] };

  zerarLimiteDoEmail(convite.email);
  await signIn(usuario.id);
  redirect(await destinoDepoisDoLogin(usuario.id));
}
