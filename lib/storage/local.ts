import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { chaveValida } from "./chave";
import type { Armazenamento } from "./tipos";

export const PREFIXO_URL_LOCAL = "/arquivos";

/** Leitura de um arquivo do driver local (usada pela rota /arquivos). */
export type ArmazenamentoLocal = Armazenamento & {
  /** Bytes do objeto, ou null se a key é inválida ou o arquivo não existe. */
  ler(key: string): Promise<Buffer | null>;
};

/**
 * Driver de disco. Só aceita keys no formato gerado pelo servidor (chaveValida): sem `..`, sem
 * caminho absoluto, sem extensão diferente de .webp. Mesmo assim, o caminho final é conferido
 * para ficar dentro do diretório.
 */
export function criarArmazenamentoLocal(diretorio: string): ArmazenamentoLocal {
  const raiz = resolve(diretorio);

  function caminhoDe(key: string): string {
    if (!chaveValida(key)) throw new RangeError(`key fora do formato: ${key}`);
    const caminho = resolve(raiz, key);
    if (!caminho.startsWith(raiz + sep)) throw new RangeError(`key fora do diretório: ${key}`);
    return caminho;
  }

  return {
    driver: "local",
    async put(key, body) {
      const destino = caminhoDe(key);
      await mkdir(dirname(destino), { recursive: true });
      // Escreve num arquivo temporário e troca no fim: quem lê nunca vê foto pela metade.
      const temporario = `${destino}.${randomUUID()}.tmp`;
      await writeFile(temporario, body);
      await rename(temporario, destino);
    },
    async delete(key) {
      await rm(caminhoDe(key), { force: true });
    },
    async ler(key) {
      if (!chaveValida(key)) return null;
      try {
        return await readFile(caminhoDe(key));
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw err;
      }
    },
    publicUrl(key) {
      return `${PREFIXO_URL_LOCAL}/${key}`;
    },
  };
}
