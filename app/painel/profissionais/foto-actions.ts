"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireNegocio } from "../_lib/guards";
import { formText, type ActionState } from "@/lib/validation/common";
import { armazenamentoParaEnvio, enviarFotoDePerfil, MENSAGEM_NAO_ENCONTRADO } from "@/lib/fotos/envio";
import { limiteDeEnvioDeFoto, MENSAGEM_LIMITE_DE_ENVIO } from "@/lib/fotos/limite";
import { trocarFotoDoProfissional } from "@/lib/fotos/persistencia";
import { chaveDaFotoDoProfissional } from "@/lib/storage/chave";

/** Foto de um profissional, enviada pelo dono em Profissionais → Editar. */
export async function enviarFotoDoProfissional(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const staffId = z.uuid().safeParse(formText(formData, "staffId"));
  if (!staffId.success) return { ok: false, message: "Profissional inválido." };
  if (!limiteDeEnvioDeFoto.tentar(`foto:${userId}`).ok) {
    return { ok: false, message: MENSAGEM_LIMITE_DE_ENVIO };
  }
  const armazenamento = armazenamentoParaEnvio();
  if (!armazenamento.ok) return armazenamento;

  const resultado = await enviarFotoDePerfil({
    arquivo: formData.get("foto"),
    armazenamento: armazenamento.armazenamento,
    gerarChave: () => chaveDaFotoDoProfissional(business.id, staffId.data),
    trocar: (novaKey) => trocarFotoDoProfissional(userId, staffId.data, novaKey),
  });
  if (resultado.ok) revalidatePath("/painel/profissionais");
  return resultado;
}

export async function removerFotoDoProfissional(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId } = await requireNegocio();
  const staffId = z.uuid().safeParse(formText(formData, "staffId"));
  if (!staffId.success) return { ok: false, message: "Profissional inválido." };
  const removeu = await trocarFotoDoProfissional(userId, staffId.data, null).catch(() => null);
  if (removeu === null) return { ok: false, message: "Não foi possível remover a foto." };
  if (!removeu) return { ok: false, message: MENSAGEM_NAO_ENCONTRADO };
  revalidatePath("/painel/profissionais");
  return { ok: true, message: "Foto removida." };
}
