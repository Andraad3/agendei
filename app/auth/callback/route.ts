import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Destino do magic link. O Supabase redireciona com `?code=` (PKCE); trocamos o código
 * por uma sessão (cookies) e mandamos o dono para o painel.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL("/painel", origin));
    }
  }

  return NextResponse.redirect(new URL("/login?erro=link", origin));
}
