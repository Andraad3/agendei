import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, getSessionUser } from "@/lib/auth/session";

/**
 * Filtro de entrada (roda em Node). Não é a verificação definitiva: cada página e action do
 * painel chama requireUser/requireNegocio no servidor.
 *   - /painel/** sem cookie de sessão: manda para /login.
 *   - /login e /cadastro com sessão válida: manda para /painel.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE.name)?.value;

  if (pathname.startsWith("/painel")) {
    if (!token) return NextResponse.redirect(new URL("/login", request.url));
    return NextResponse.next();
  }

  if (token && (await getSessionUser(token))) {
    return NextResponse.redirect(new URL("/painel", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/painel/:path*", "/login", "/cadastro"],
};
