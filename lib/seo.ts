/**
 * Regras de compartilhamento e indexação (sitemap, robots, metadados). Funções puras: quem chama
 * (app/sitemap.ts, app/robots.ts, app/layout.tsx) lê o ambiente e passa a origem.
 */

/** Origem usada quando APP_URL não existe (dev e testes), igual ao padrão de lib/fotos/url.ts. */
export const ORIGEM_PADRAO = "http://localhost:3000";

/**
 * Rotas do painel e de fluxos pessoais: nunca indexadas. A barra final evita bloquear por engano um
 * negócio cujo slug só começa igual (ex.: `profissional-da-silva`, que não está em RESERVED_SLUGS).
 */
export const ROTAS_PRIVADAS = ["/painel/", "/profissional/", "/reserva/", "/api/"] as const;

/** Páginas públicas listadas no sitemap. A demo é a vitrine do portfólio. */
export const PAGINAS_PUBLICAS = [
  { caminho: "/", prioridade: 1, frequencia: "weekly" },
  { caminho: "/navalha-do-odair", prioridade: 0.8, frequencia: "weekly" },
] as const;

export type FrequenciaDaPagina = "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";

export type EntradaDoSitemap = {
  url: string;
  lastModified: Date;
  changeFrequency: FrequenciaDaPagina;
  priority: number;
};

/**
 * Origem pública sem barra final. Lê APP_URL (a mesma variável dos links de e-mail e das fotos).
 * Recebe o ambiente como parâmetro para o teste não depender de process.env.
 */
export function origemDoSite(ambiente: Record<string, string | undefined> = process.env): string {
  const bruta = ambiente.APP_URL?.trim() || ORIGEM_PADRAO;
  return bruta.replace(/\/+$/, "");
}

/** Sitemap com URL absoluta: a origem e o caminho, sem barra dupla. */
export function montarSitemap(origem: string, agora: Date): EntradaDoSitemap[] {
  const base = origem.replace(/\/+$/, "");
  return PAGINAS_PUBLICAS.map((pagina) => ({
    url: `${base}${pagina.caminho === "/" ? "" : pagina.caminho}`,
    lastModified: agora,
    changeFrequency: pagina.frequencia,
    priority: pagina.prioridade,
  }));
}

/** Regras do robots.txt: tudo liberado, exceto as rotas privadas, e o endereço do sitemap. */
export function montarRobots(origem: string) {
  const base = origem.replace(/\/+$/, "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...ROTAS_PRIVADAS] },
    sitemap: `${base}/sitemap.xml`,
  };
}
