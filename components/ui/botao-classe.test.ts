import { describe, expect, it } from "vitest";
import { botaoClasse, type ButtonVariant } from "./button";
import { iniciaisDe } from "./avatar";
import { campoClasse } from "./form";
import { TONS } from "./tons";

const TODAS: ButtonVariant[] = [
  "primary", "default", "subtle", "danger", "danger-subtle", "danger-ghost", "link",
  "ticket", "ticket-perigo", "pilula", "pilula-sm", "opcao", "servico", "horario",
];

/** Propriedades que o Tailwind não ordena de forma garantida quando aparecem duas vezes. */
const GRUPOS = [/^gap-/, /^justify-/, /^rounded(-|$)/, /^font-(medium|semibold|bold)$/, /^text-(xs|sm|base|lg)$/];

describe("botaoClasse", () => {
  it.each(TODAS)("%s não repete a mesma propriedade em duas classes", (variante) => {
    const classes = botaoClasse({ variant: variante }).split(/\s+/).filter((c) => !c.includes(":"));
    for (const grupo of GRUPOS) {
      expect(classes.filter((c) => grupo.test(c)).length, `${variante}: ${grupo}`).toBeLessThanOrEqual(1);
    }
  });

  it("os botões do painel têm alvo de 44px no celular e voltam ao compacto de sm para cima", () => {
    for (const tamanho of ["sm", "md"] as const) {
      const classe = botaoClasse({ size: tamanho });
      expect(classe).toContain("min-h-11");
      expect(classe).toMatch(/sm:min-h-(8|9)/);
    }
    expect(botaoClasse({ size: "icon" })).toContain("size-11");
  });

  it("variantes ticket usam o tamanho grande por padrão", () => {
    expect(botaoClasse({ variant: "ticket" })).toContain("min-h-14");
  });

  it("aceita classes extras no fim", () => {
    expect(botaoClasse({ className: "w-full" }).endsWith("w-full")).toBe(true);
  });
});

describe("campoClasse", () => {
  it("o campo md tem 44px no celular e o lg 48px", () => {
    expect(campoClasse("md")).toContain("min-h-11");
    expect(campoClasse("lg")).toContain("min-h-12");
  });
  it("fullWidth alterna a largura", () => {
    expect(campoClasse("md", false)).toContain("w-auto");
    expect(campoClasse("md", true)).toContain("w-full");
  });
});

describe("TONS", () => {
  it("define todos os tons com fundo e texto", () => {
    for (const tom of ["success", "warning", "danger", "info", "neutral"] as const) {
      expect(TONS[tom].suave).toMatch(/^bg-/);
      expect(TONS[tom].texto).toMatch(/^text-/);
    }
  });
});

describe("iniciaisDe", () => {
  it("usa até duas iniciais em maiúsculas", () => {
    expect(iniciaisDe("caíque silva santos")).toBe("CS");
    expect(iniciaisDe("  Zé ")).toBe("Z");
  });
  it("devolve ? sem nome", () => {
    expect(iniciaisDe("  ")).toBe("?");
  });
});
