import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS, isReservedSlug, slugDoCaminhoPublico, slugify } from "@/lib/slug";

/** Nomes de rota de primeiro nível do app (pastas com page/route e metadados de arquivo). */
function rotasDoPrimeiroNivel(): string[] {
  const raiz = join(process.cwd(), "app");
  const pastas = readdirSync(raiz, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^[a-z]/.test(e.name))
    .map((e) => e.name)
    .filter((nome) => ["page.tsx", "page.ts", "route.ts"].some((f) => existsSync(join(raiz, nome, f))));
  const arquivos = readdirSync(raiz)
    .map((f) => f.match(/^(apple-icon|opengraph-image)\.(tsx|ts|jsx|js)$/)?.[1])
    .filter((nome): nome is string => Boolean(nome));
  return [...pastas, ...arquivos];
}

describe("slugify", () => {
  it("remove acentos e troca espaços por hífen", () => {
    expect(slugify("Barbearia do Zé")).toBe("barbearia-do-ze");
  });

  it("colapsa separadores e apara as pontas", () => {
    expect(slugify("  Studio  &  Tattoo!! ")).toBe("studio-tattoo");
  });

  it("preserva números", () => {
    expect(slugify("Quadra 7 Society")).toBe("quadra-7-society");
  });
});

describe("isReservedSlug", () => {
  it.each(["painel", "login", "logout", "auth", "api", "reserva", "_next", "favicon.ico"])(
    "recusa o slug reservado %s",
    (slug) => {
      expect(isReservedSlug(slug)).toBe(true);
    },
  );

  it("ignora maiúsculas ao comparar", () => {
    expect(isReservedSlug("Painel")).toBe(true);
  });

  it("aceita slugs comuns, inclusive os que só começam igual a uma reserva", () => {
    expect(isReservedSlug("barbearia-do-ze")).toBe(false);
    expect(isReservedSlug("painelista")).toBe(false);
    expect(isReservedSlug("login-studio")).toBe(false);
  });

  it("toda entrada da lista é reconhecida", () => {
    for (const slug of RESERVED_SLUGS) {
      expect(isReservedSlug(slug)).toBe(true);
    }
  });

  it("reconhece o slug de /:slug e /:slug/confirmado", () => {
    expect(slugDoCaminhoPublico(["navalha-do-odair"])).toBe("navalha-do-odair");
    expect(slugDoCaminhoPublico(["navalha-do-odair", "confirmado"])).toBe("navalha-do-odair");
  });

  it("não trata como negócio rotas do app, caminhos profundos ou a raiz", () => {
    expect(slugDoCaminhoPublico(["painel"])).toBeNull();
    expect(slugDoCaminhoPublico(["login"])).toBeNull();
    expect(slugDoCaminhoPublico(["painel", "servicos"])).toBeNull();
    expect(slugDoCaminhoPublico(["odair", "agenda"])).toBeNull();
    expect(slugDoCaminhoPublico(["odair", "confirmado", "x"])).toBeNull();
    expect(slugDoCaminhoPublico([])).toBeNull();
  });

  it("reserva toda rota de primeiro nível do app (o proxy não checa negócio nelas)", () => {
    const rotas = rotasDoPrimeiroNivel();
    expect(rotas).toContain("login");
    for (const rota of rotas) {
      expect(isReservedSlug(rota), `rota ${rota} precisa estar em RESERVED_SLUGS`).toBe(true);
    }
  });
});
