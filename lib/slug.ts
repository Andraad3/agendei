/**
 * Gera o slug público de um negócio a partir do nome
 * (ex.: "Barbearia do Zé" -> "barbearia-do-ze").
 */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Slugs que não podem virar página pública: colidem com rotas do app
 * (`/painel`, `/login`, `/api`...), com assets ou com nomes reservados do sistema.
 */
export const RESERVED_SLUGS = [
  "painel",
  "ui",
  "login",
  "logout",
  "auth",
  "api",
  "reserva",
  "cadastro",
  "convite",
  "arquivos",
  "profissional",
  "nao-encontrada",
  "apple-icon",
  "opengraph-image",
  "admin",
  "app",
  "www",
  "_next",
  "static",
  "assets",
  "public",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "dashboard",
  "settings",
  "configuracoes",
  "onboarding",
  "suporte",
  "help",
  "termos",
  "privacidade",
] as const;

const RESERVED = new Set<string>(RESERVED_SLUGS);

/** Verdadeiro se o slug (já normalizado) não pode ser usado por um negócio. */
export function isReservedSlug(slug: string): boolean {
  return RESERVED.has(slug.toLowerCase());
}

/**
 * Slug do negócio num caminho público: `/:slug` ou `/:slug/confirmado`. Devolve null para os
 * demais caminhos (inclusive os de nome reservado, que são rotas do app).
 */
export function slugDoCaminhoPublico(segmentos: readonly string[]): string | null {
  const [slug, resto] = segmentos;
  if (!slug) return null;
  const ehPaginaDeNegocio = segmentos.length === 1 || (segmentos.length === 2 && resto === "confirmado");
  return ehPaginaDeNegocio && !isReservedSlug(slug) ? slug : null;
}
