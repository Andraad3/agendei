/**
 * Interface do armazenamento de fotos. Dois drivers: `r2` (API S3 do Cloudflare R2, produção) e
 * `local` (disco, desenvolvimento e testes). Quem usa não sabe qual é: só a key e a URL pública.
 */
export type Armazenamento = {
  readonly driver: "local" | "r2";
  /** Grava o objeto. A key é sempre gerada pelo servidor (lib/storage/chave.ts). */
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Apaga o objeto. Apagar algo que não existe não é erro. */
  delete(key: string): Promise<void>;
  /** URL pública do objeto (absoluta no R2; caminho /arquivos/... no driver local). */
  publicUrl(key: string): string;
};

/** Cache-Control de toda foto: a key muda a cada envio, então o arquivo nunca muda. */
export const CACHE_CONTROL_FOTO = "public, max-age=31536000, immutable";
