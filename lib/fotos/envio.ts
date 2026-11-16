/**
 * Envio de uma foto de perfil: processar → gravar a key nova → trocar a key no banco. Se a troca
 * falha, a key nova é apagada (melhor esforço, logado): nada fica órfão no armazenamento. A key
 * antiga não é apagada aqui; a troca no banco enfileira o job `delete_object` na mesma transação.
 *
 * Sem import do Next: quem chama (as actions) decide o papel do banco e o que mostrar ao usuário.
 */
import {
  ErroImagem,
  MENSAGEM_FORMATO,
  TAMANHO_MAXIMO_FOTO_BYTES,
  processarFotoDePerfil,
} from "@/lib/imagens/processar";
import { ErroConfigArmazenamento, obterArmazenamento } from "@/lib/storage";
import type { Armazenamento } from "@/lib/storage/tipos";
import type { ActionState } from "@/lib/validation/common";

export const MENSAGEM_ERRO_ARMAZENAMENTO = "Não foi possível salvar a foto. Tente de novo.";
export const MENSAGEM_NAO_ENCONTRADO = "Não encontramos este cadastro para trocar a foto.";

/** Armazenamento do processo, ou a mensagem para o usuário se o driver está mal configurado. */
export function armazenamentoParaEnvio(): { ok: true; armazenamento: Armazenamento } | { ok: false; message: string } {
  try {
    return { ok: true, armazenamento: obterArmazenamento() };
  } catch (err) {
    const detalhe = err instanceof ErroConfigArmazenamento ? err.message : "erro desconhecido";
    console.error(`foto: armazenamento indisponível: ${detalhe}`);
    return { ok: false, message: MENSAGEM_ERRO_ARMAZENAMENTO };
  }
}

export type EntradaEnvioFoto = {
  /** Arquivo do formulário, já lido como o FormData entrega (pode não ser um arquivo). */
  arquivo: FormDataEntryValue | null;
  armazenamento: Armazenamento;
  /** Gera a key nova no servidor (lib/storage/chave.ts). Chamada uma vez por envio. */
  gerarChave: () => string;
  /**
   * Troca a key no banco (e enfileira a limpeza da antiga, na mesma transação). Devolve false se
   * o cadastro não existe ou não é do usuário (RLS). Pode lançar erro de banco.
   */
  trocar: (novaKey: string) => Promise<boolean>;
  /** Registro de falhas inesperadas (sem dados pessoais). Padrão: console.error. */
  registrar?: (mensagem: string, erro: unknown) => void;
};

/** Caminho feliz e todos os erros esperados viram ActionState; falha inesperada vira mensagem genérica. */
export async function enviarFotoDePerfil(entrada: EntradaEnvioFoto): Promise<ActionState> {
  const registrar = entrada.registrar ?? ((mensagem, erro) => console.error(mensagem, erro));
  const arquivo = entrada.arquivo;

  // Checagem barata antes de ler o arquivo inteiro na memória.
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { ok: false, message: MENSAGEM_FORMATO };
  }
  if (arquivo.size > TAMANHO_MAXIMO_FOTO_BYTES) {
    return { ok: false, message: MENSAGEM_FORMATO };
  }

  let imagem: Buffer;
  try {
    imagem = await processarFotoDePerfil(new Uint8Array(await arquivo.arrayBuffer()));
  } catch (err) {
    if (err instanceof ErroImagem) return { ok: false, message: err.message };
    registrar("foto: falha ao processar a imagem", err);
    return { ok: false, message: MENSAGEM_FORMATO };
  }

  const novaKey = entrada.gerarChave();
  try {
    await entrada.armazenamento.put(novaKey, imagem, "image/webp");
  } catch (err) {
    registrar("foto: falha ao gravar no armazenamento", err);
    return { ok: false, message: MENSAGEM_ERRO_ARMAZENAMENTO };
  }

  let trocou: boolean;
  try {
    trocou = await entrada.trocar(novaKey);
  } catch (err) {
    await apagarNovaKey(entrada.armazenamento, novaKey, registrar);
    registrar("foto: falha ao trocar a key no banco", err);
    return { ok: false, message: MENSAGEM_ERRO_ARMAZENAMENTO };
  }

  if (!trocou) {
    await apagarNovaKey(entrada.armazenamento, novaKey, registrar);
    return { ok: false, message: MENSAGEM_NAO_ENCONTRADO };
  }
  return { ok: true, message: "Foto atualizada." };
}

async function apagarNovaKey(
  armazenamento: Armazenamento,
  key: string,
  registrar: (mensagem: string, erro: unknown) => void,
): Promise<void> {
  try {
    await armazenamento.delete(key);
  } catch (err) {
    registrar(`foto: não foi possível apagar a key órfã ${key}`, err);
  }
}
