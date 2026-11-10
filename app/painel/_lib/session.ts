import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Usuário logado (dono) ou null. Validado no servidor do Supabase. */
export const getOwner = cache(async () => {
  // A validação do token usa o relógio: só faz sentido em request time.
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export const BUSINESS_COLUMNS =
  "id, name, slug, timezone, min_notice_minutes, buffer_minutes, cancel_notice_minutes" as const;

/**
 * Negócio do dono logado (MVP: um por dono), lido com a sessão do usuário (RLS).
 * Devolve null quando o dono ainda não fez o onboarding.
 */
export const getOwnerBusiness = cache(async () => {
  await connection();
  const owner = await getOwner();
  if (!owner) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("businesses")
    .select(BUSINESS_COLUMNS)
    .eq("owner_id", owner.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Falha ao carregar o negócio: ${error.message}`);
  return data;
});

export type OwnerBusiness = NonNullable<Awaited<ReturnType<typeof getOwnerBusiness>>>;
