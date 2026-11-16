import "server-only";
import { obterArmazenamento } from "@/lib/storage";

/** URL pública da foto (R2: absoluta; local: /arquivos/...). Null quando não há foto. */
export function urlDaFoto(key: string | null | undefined): string | null {
  if (!key) return null;
  return obterArmazenamento().publicUrl(key);
}

/**
 * URL absoluta da foto, para `og:image` (redes sociais exigem URL completa). No driver local a
 * URL é relativa: usa APP_URL.
 */
export function urlAbsolutaDaFoto(key: string | null | undefined): string | null {
  const url = urlDaFoto(key);
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${url}`;
}
