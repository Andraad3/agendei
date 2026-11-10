import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { SUPABASE_URL, getSecretKey } from "./env";

/**
 * Cliente com a chave secreta (bypass de RLS). Somente no servidor e só quando
 * não houver alternativa com RLS/RPC (ex.: worker de jobs).
 */
export function createAdminClient() {
  return createClient<Database>(SUPABASE_URL, getSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
