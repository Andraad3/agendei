import { describe, expect, it } from "vitest";
import { ORIGEM_PADRAO, PAGINAS_PUBLICAS, montarRobots, montarSitemap, origemDoSite } from "@/lib/seo";

describe("origemDoSite", () => {
  it("usa APP_URL, sem barra no final", () => {
    expect(origemDoSite({ APP_URL: "https://agendei.exemplo.com.br/" })).toBe("https://agendei.exemplo.com.br");
    expect(origemDoSite({ APP_URL: "https://agendei.exemplo.com.br///" })).toBe("https://agendei.exemplo.com.br");
  });

  it("sem APP_URL (ou vazia), cai no padrão de dev", () => {
    expect(origemDoSite({})).toBe(ORIGEM_PADRAO);
    expect(origemDoSite({ APP_URL: "   " })).toBe(ORIGEM_PADRAO);
  });
});

describe("montarSitemap", () => {
  const agora = new Date("2026-11-30T12:00:00Z");

  it("lista o início e a página demo com URL absoluta", () => {
    const entradas = montarSitemap("https://agendei.exemplo.com.br", agora);
    expect(entradas.map((e) => e.url)).toEqual([
      "https://agendei.exemplo.com.br",
      "https://agendei.exemplo.com.br/navalha-do-odair",
    ]);
  });

  it("não duplica a barra quando a origem vem com barra final", () => {
    const entradas = montarSitemap("https://agendei.exemplo.com.br/", agora);
    expect(entradas[1].url).toBe("https://agendei.exemplo.com.br/navalha-do-odair");
    expect(entradas.every((e) => !e.url.includes("//", "https://".length))).toBe(true);
  });

  it("usa a data recebida e as prioridades da lista de páginas", () => {
    const entradas = montarSitemap(ORIGEM_PADRAO, agora);
    expect(entradas.every((e) => e.lastModified === agora)).toBe(true);
    expect(entradas.map((e) => e.priority)).toEqual(PAGINAS_PUBLICAS.map((p) => p.prioridade));
  });
});

describe("montarRobots", () => {
  it("libera o site e bloqueia painel, profissional, reserva e api", () => {
    const regras = montarRobots("https://agendei.exemplo.com.br");
    expect(regras.rules).toEqual({
      userAgent: "*",
      allow: "/",
      disallow: ["/painel/", "/profissional/", "/reserva/", "/api/"],
    });
  });

  it("aponta para o sitemap na mesma origem, sem barra dupla", () => {
    expect(montarRobots("https://agendei.exemplo.com.br/").sitemap).toBe("https://agendei.exemplo.com.br/sitemap.xml");
  });
});
