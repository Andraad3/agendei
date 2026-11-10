import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./env";

/**
 * Cliente anônimo, sem sessão (role `anon`), para a página pública de reservas.
 * Mesmo que o visitante esteja logado como dono de outro negócio, a página pública
 * deve usar este cliente: as policies públicas valem só para `anon`.
 * Atenção: `anon` só tem GRANT em colunas específicas de `businesses` e `staff`;
 * selecione colunas explícitas (nada de `select("*")` nessas tabelas).
 */
export function createPublicClient() {
  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
