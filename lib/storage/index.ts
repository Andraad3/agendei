import { criarArmazenamentoLocal, type ArmazenamentoLocal } from "./local";
import { criarArmazenamentoR2 } from "./r2";
import { lerConfigArmazenamento } from "./config";
import type { Armazenamento } from "./tipos";

export { chaveDaFotoDoNegocio, chaveDaFotoDoProfissional, chaveValida } from "./chave";
export { lerConfigArmazenamento, ErroConfigArmazenamento } from "./config";
export type { Armazenamento } from "./tipos";
export { CACHE_CONTROL_FOTO } from "./tipos";
export type { ArmazenamentoLocal } from "./local";

let emUso: Armazenamento | undefined;

/**
 * Armazenamento do processo, escolhido por STORAGE_DRIVER. Criado na primeira chamada; config
 * inválida lança ErroConfigArmazenamento com a lista do que falta.
 */
export function obterArmazenamento(): Armazenamento {
  emUso ??= construir();
  return emUso;
}

/** O driver local, ou null se o driver ativo é outro (a rota /arquivos responde 404 nesse caso). */
export function obterArmazenamentoLocal(): ArmazenamentoLocal | null {
  const config = lerConfigArmazenamento();
  if (config.driver !== "local") return null;
  return criarArmazenamentoLocal(config.dir);
}

function construir(): Armazenamento {
  const config = lerConfigArmazenamento();
  if (config.driver === "r2") return criarArmazenamentoR2(config);
  return criarArmazenamentoLocal(config.dir);
}
