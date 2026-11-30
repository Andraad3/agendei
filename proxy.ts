import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, getSessionUser } from "@/lib/auth/session";
import { existeNegocioComSlug } from "@/lib/db/negocios";
import { slugDoCaminhoPublico } from "@/lib/slug";

/**
 * Filtro de entrada (roda em Node). Não é a verificação definitiva: cada página e action do
 * painel chama requireUser/requireNegocio no servidor.
 *   - /:slug e /:slug/confirmado de um negócio inexistente: reescreve para /nao-encontrada, que
 *     responde 404. Precisa estar aqui: dentro da página o streaming já mandou 200 (ver docs de
 *     loading, "Status codes").
 *   - /painel/** e /profissional/** sem cookie de sessão: manda para /login.
 *   - /login e /cadastro com sessão válida: manda para /painel.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const slug = slugDoCaminhoPublico(pathname.split("/").filter(Boolean));

  if (slug) {
    if (!(await existeNegocioComSlug(slug))) {
      return NextResponse.rewrite(new URL("/nao-encontrada", request.url));
    }
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE.name)?.value;

  if (pathname.startsWith("/painel") || pathname.startsWith("/profissional")) {
    if (!token) return NextResponse.redirect(new URL("/login", request.url));
    return NextResponse.next();
  }

  if (token && (await getSessionUser(token))) {
    return NextResponse.redirect(new URL("/painel", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // `[^/.]+`: segmento sem ponto (assim robots.txt, sitemap.xml e favicon.ico ficam de fora).
  matcher: [
    "/painel/:path*",
    "/profissional/:path*",
    "/login",
    "/cadastro",
    "/:slug([^/.]+)",
    "/:slug([^/.]+)/confirmado",
  ],
};
