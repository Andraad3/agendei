import "server-only";
import { obterArmazenamento } from "@/lib/storage";

/** URL pública da foto (R2: absoluta; local: /arquivos/...). Null quando não há foto. */
export function urlDaFoto(key: string | null | undefined): string | null {
  if (!key) return null;
  return obterArmazenamento().publicUrl(key);
}
