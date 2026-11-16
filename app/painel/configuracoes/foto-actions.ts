"use server";

import { revalidatePath } from "next/cache";
import { requireNegocio } from "../_lib/guards";
import type { ActionState } from "@/lib/validation/common";
import { armazenamentoParaEnvio, enviarFotoDePerfil, MENSAGEM_NAO_ENCONTRADO } from "@/lib/fotos/envio";
import { limiteDeEnvioDeFoto, MENSAGEM_LIMITE_DE_ENVIO } from "@/lib/fotos/limite";
import { trocarFotoDoNegocio } from "@/lib/fotos/persistencia";
import { chaveDaFotoDoNegocio } from "@/lib/storage/chave";

/** Foto/logo do negócio, mostrada na página pública e no menu do painel. */
export async function enviarFotoDoNegocio(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  if (!limiteDeEnvioDeFoto.tentar(`foto:${userId}`).ok) {
    return { ok: false, message: MENSAGEM_LIMITE_DE_ENVIO };
  }
  const armazenamento = armazenamentoParaEnvio();
  if (!armazenamento.ok) return armazenamento;

  const resultado = await enviarFotoDePerfil({
    arquivo: formData.get("foto"),
    armazenamento: armazenamento.armazenamento,
    gerarChave: () => chaveDaFotoDoNegocio(business.id),
    trocar: (novaKey) => trocarFotoDoNegocio(userId, business.id, novaKey),
  });
  if (resultado.ok) revalidarNegocio(business.slug);
  return resultado;
}

export async function removerFotoDoNegocio(): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const removeu = await trocarFotoDoNegocio(userId, business.id, null).catch(() => null);
  if (removeu === null) return { ok: false, message: "Não foi possível remover a foto." };
  if (!removeu) return { ok: false, message: MENSAGEM_NAO_ENCONTRADO };
  revalidarNegocio(business.slug);
  return { ok: true, message: "Foto removida." };
}

function revalidarNegocio(slug: string) {
  revalidatePath("/painel", "layout");
  revalidatePath(`/${slug}`);
}
