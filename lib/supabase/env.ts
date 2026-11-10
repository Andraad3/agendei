/**
 * Variáveis de ambiente do Supabase. Os fallbacks são os padrões do Supabase
 * local (ver `.env.example`), para que dev e testes funcionem sem `.env.local`.
 */
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";

export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  "CHAVE_LOCAL_DO_SUPABASE_REMOVIDA";

/** Somente no servidor. */
export function getSecretKey(): string {
  return (
    process.env.SUPABASE_SECRET_KEY ?? "CHAVE_LOCAL_DO_SUPABASE_REMOVIDA"
  );
}
