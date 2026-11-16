"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireNegocio } from "../_lib/guards";
import { formText, type ActionState } from "@/lib/validation/common";
import { armazenamentoParaEnvio } from "@/lib/fotos/envio";
import { limiteDeEnvioDeFoto, MENSAGEM_LIMITE_DE_ENVIO } from "@/lib/fotos/limite";
import {
  ErroImagem,
  MENSAGEM_FORMATO,
  TAMANHO_MAXIMO_FOTO_BYTES,
  processarFotoDeGaleria,
} from "@/lib/imagens/processar";
import {
  adicionarFotoAoServico,
  editarTextoAlternativo,
  MAX_TEXTO_ALTERNATIVO,
  moverFotoDoServico,
  removerFotoDoServico,
  type MotivoFalhaAdicionar,
} from "@/lib/painel/fotos-servico";

/*
 * Fotos dos serviços (E3). Uma foto por requisição: o cliente envia os arquivos em sequência, com
 * progresso (app/painel/servicos/fotos-servico.tsx). O limite de 5 MB e o bodySizeLimit do Next
 * (next.config.ts) cobrem o envio; a validação de verdade é do conteúdo (lib/imagens/processar.ts).
 */

const MENSAGEM_SERVICO_INVALIDO = "Serviço inválido.";
const MENSAGEM_FOTO_INVALIDA = "Foto inválida.";
const MENSAGEM_ERRO_FOTO = "Não foi possível salvar a foto. Tente de novo.";

const MENSAGEM_FALHA_ADICIONAR: Record<MotivoFalhaAdicionar, string> = {
  "servico-nao-encontrado": "Serviço não encontrado.",
  limite: "Este serviço já tem 6 fotos. Remova uma para adicionar outra.",
  erro: MENSAGEM_ERRO_FOTO,
};

export async function enviarFotoDoServico(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const servicoId = z.uuid().safeParse(formText(formData, "serviceId"));
  if (!servicoId.success) return { ok: false, message: MENSAGEM_SERVICO_INVALIDO };
  if (!limiteDeEnvioDeFoto.tentar(`foto:${userId}`).ok) {
    return { ok: false, message: MENSAGEM_LIMITE_DE_ENVIO };
  }

  const arquivo = formData.get("foto");
  if (!(arquivo instanceof File) || arquivo.size === 0 || arquivo.size > TAMANHO_MAXIMO_FOTO_BYTES) {
    return { ok: false, message: MENSAGEM_FORMATO };
  }

  const armazenamento = armazenamentoParaEnvio();
  if (!armazenamento.ok) return armazenamento;

  let imagem;
  try {
    imagem = await processarFotoDeGaleria(new Uint8Array(await arquivo.arrayBuffer()));
  } catch (err) {
    if (err instanceof ErroImagem) return { ok: false, message: err.message };
    console.error("foto de serviço: falha ao processar a imagem", err);
    return { ok: false, message: MENSAGEM_FORMATO };
  }

  const resultado = await adicionarFotoAoServico({
    userId,
    businessId: business.id,
    serviceId: servicoId.data,
    imagem,
    armazenamento: armazenamento.armazenamento,
  });
  if (!resultado.ok) return { ok: false, message: MENSAGEM_FALHA_ADICIONAR[resultado.motivo] };

  revalidarServicos(business.slug);
  return { ok: true, message: `Foto ${resultado.foto.position + 1} adicionada.` };
}

export async function excluirFotoDoServico(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const fotoId = z.uuid().safeParse(formText(formData, "fotoId"));
  if (!fotoId.success) return { ok: false, message: MENSAGEM_FOTO_INVALIDA };

  const removeu = await removerFotoDoServico(userId, fotoId.data).catch(() => null);
  if (removeu === null) return { ok: false, message: "Não foi possível remover a foto." };
  if (!removeu) return { ok: false, message: "Foto não encontrada." };

  revalidarServicos(business.slug);
  return { ok: true, message: "Foto removida." };
}

export async function reordenarFotoDoServico(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const fotoId = z.uuid().safeParse(formText(formData, "fotoId"));
  if (!fotoId.success) return { ok: false, message: MENSAGEM_FOTO_INVALIDA };
  const direcao = formText(formData, "direcao");
  if (direcao !== "anterior" && direcao !== "proxima") return { ok: false, message: MENSAGEM_FOTO_INVALIDA };

  const resultado = await moverFotoDoServico(userId, fotoId.data, direcao).catch(() => null);
  if (resultado === null) return { ok: false, message: "Não foi possível reordenar as fotos." };
  if (resultado === "nao-encontrada") return { ok: false, message: "Foto não encontrada." };
  if (resultado === "sem-vizinho") return { ok: false, message: "A foto já está nessa posição." };

  revalidarServicos(business.slug);
  return { ok: true, message: "Ordem atualizada." };
}

export async function salvarTextoAlternativo(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { userId, business } = await requireNegocio();
  const fotoId = z.uuid().safeParse(formText(formData, "fotoId"));
  if (!fotoId.success) return { ok: false, message: MENSAGEM_FOTO_INVALIDA };
  const alt = formText(formData, "alt").trim();
  if (alt.length > MAX_TEXTO_ALTERNATIVO) {
    return { ok: false, message: `O texto alternativo tem no máximo ${MAX_TEXTO_ALTERNATIVO} caracteres.`, fieldErrors: { alt: "Muito longo" } };
  }

  const salvou = await editarTextoAlternativo(userId, fotoId.data, alt).catch(() => null);
  if (salvou === null) return { ok: false, message: "Não foi possível salvar o texto." };
  if (!salvou) return { ok: false, message: "Foto não encontrada." };

  revalidarServicos(business.slug);
  return { ok: true, message: "Texto alternativo salvo." };
}

function revalidarServicos(slug: string) {
  revalidatePath("/painel/servicos");
  revalidatePath(`/${slug}`);
}
