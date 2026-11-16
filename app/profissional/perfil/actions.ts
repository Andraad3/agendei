"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "../_lib/guards";
import type { ActionState } from "@/lib/validation/common";
import { armazenamentoParaEnvio, enviarFotoDePerfil, MENSAGEM_NAO_ENCONTRADO } from "@/lib/fotos/envio";
import { limiteDeEnvioDeFoto, MENSAGEM_LIMITE_DE_ENVIO } from "@/lib/fotos/limite";
import { trocarMinhaFoto } from "@/lib/fotos/persistencia";
import { chaveDaFotoDoProfissional } from "@/lib/storage/chave";

/** O próprio profissional troca a própria foto (só a linha ligada à conta). */
export async function enviarMinhaFoto(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, vinculo } = await requireStaff();
  if (!limiteDeEnvioDeFoto.tentar(`foto:${userId}`).ok) {
    return { ok: false, message: MENSAGEM_LIMITE_DE_ENVIO };
  }
  const armazenamento = armazenamentoParaEnvio();
  if (!armazenamento.ok) return armazenamento;

  const resultado = await enviarFotoDePerfil({
    arquivo: formData.get("foto"),
    armazenamento: armazenamento.armazenamento,
    gerarChave: () => chaveDaFotoDoProfissional(vinculo.businessId, vinculo.staffId),
    trocar: (novaKey) => trocarMinhaFoto(userId, novaKey),
  });
  if (resultado.ok) revalidatePath("/profissional", "layout");
  return resultado;
}

export async function removerMinhaFoto(): Promise<ActionState> {
  const { userId } = await requireStaff();
  const removeu = await trocarMinhaFoto(userId, null).catch(() => null);
  if (removeu === null) return { ok: false, message: "Não foi possível remover a foto." };
  if (!removeu) return { ok: false, message: MENSAGEM_NAO_ENCONTRADO };
  revalidatePath("/profissional", "layout");
  return { ok: true, message: "Foto removida." };
}
