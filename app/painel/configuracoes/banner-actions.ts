"use server";

import { revalidatePath } from "next/cache";
import { requireNegocio } from "../_lib/guards";
import type { ActionState } from "@/lib/validation/common";
import {
  armazenamentoParaEnvio,
  enviarImagem,
  MENSAGEM_NAO_ENCONTRADO,
} from "@/lib/fotos/envio";
import { limiteDeEnvioDeFoto, MENSAGEM_LIMITE_DE_ENVIO } from "@/lib/fotos/limite";
import { trocarBannerDoNegocio } from "@/lib/fotos/persistencia";
import { processarBanner } from "@/lib/imagens/processar";
import { chaveDoBanner } from "@/lib/storage/chave";

/**
 * Banner de fundo da página pública (E4). Mesmo limite de envio das fotos (o contador é por conta,
 * então foto e banner dividem a mesma cota) e o mesmo caminho: processa, grava a key nova, troca no
 * banco com a limpeza da antiga na mesma transação, e apaga a nova se a troca falhar.
 */
export async function enviarBannerDoNegocio(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  if (!limiteDeEnvioDeFoto.tentar(`foto:${userId}`).ok) {
    return { ok: false, message: MENSAGEM_LIMITE_DE_ENVIO };
  }
  const armazenamento = armazenamentoParaEnvio();
  if (!armazenamento.ok) return armazenamento;

  const resultado = await enviarImagem<string>({
    arquivo: formData.get("banner"),
    armazenamento: armazenamento.armazenamento,
    gerarChave: () => chaveDoBanner(business.id),
    processar: async (bytes) => {
      const banner = await processarBanner(bytes);
      return { buffer: banner.buffer, dados: banner.tint };
    },
    trocar: (novaKey, tint) => trocarBannerDoNegocio(userId, business.id, { key: novaKey, tint }),
    mensagemSucesso: "Banner atualizado.",
  });
  if (resultado.ok) revalidarPaginaPublica(business.slug);
  return resultado;
}

/** Remove o banner: a página pública volta ao fundo de cores da marca. */
export async function removerBannerDoNegocio(): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const removeu = await trocarBannerDoNegocio(userId, business.id, null).catch(() => null);
  if (removeu === null) return { ok: false, message: "Não foi possível remover o banner." };
  if (!removeu) return { ok: false, message: MENSAGEM_NAO_ENCONTRADO };
  revalidarPaginaPublica(business.slug);
  return { ok: true, message: "Banner removido." };
}

function revalidarPaginaPublica(slug: string) {
  revalidatePath(`/${slug}`);
}
