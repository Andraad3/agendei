import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ACCENT_COLORS } from "@/lib/validation/business-profile";
import { AA_INTERFACE, AA_TEXTO, contraste } from "./contraste";
import { chaveDoTema, estiloDoTema, TEMAS_NEGOCIO, type PaletaNegocio } from "./negocio";

const css = readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");

/** Lê um token `--cor-x: light-dark(#claro, #escuro)` (ou cor única) do globals.css. */
function token(nome: string): { claro: string; escuro: string } {
  const valor = new RegExp(`--cor-${nome}:\\s*([^;]+);`).exec(css)?.[1].trim();
  if (!valor) throw new Error(`Token não encontrado: ${nome}`);
  const par = /^light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)$/i.exec(valor);
  return par ? { claro: par[1], escuro: par[2] } : { claro: valor, escuro: valor };
}

const MODOS = ["claro", "escuro"] as const;

describe("contraste dos 6 temas", () => {
  const pares: [string, keyof PaletaNegocio, keyof PaletaNegocio, number][] = [
    ["texto sobre o fundo", "texto", "fundo", AA_TEXTO],
    ["texto sobre o tom profundo", "texto", "profundo", AA_TEXTO],
    ["texto do bilhete", "ticketTexto", "ticket", AA_TEXTO],
    ["bilhete sobre o fundo", "ticket", "fundo", AA_INTERFACE],
    ["foco sobre o fundo", "foco", "fundo", AA_INTERFACE],
    ["texto sobre o destaque", "destaqueTexto", "destaque", AA_TEXTO],
  ];

  for (const chave of ACCENT_COLORS) {
    for (const modo of MODOS) {
      const paleta = TEMAS_NEGOCIO[chave][modo];
      it.each(pares)(`${chave} ${modo}: %s`, (_nome, a, b, minimo) => {
        expect(contraste(paleta[a], paleta[b])).toBeGreaterThanOrEqual(minimo);
      });
      it(`${chave} ${modo}: destaque legível como texto na superfície e na página`, () => {
        for (const fundo of ["surface", "page"]) {
          expect(contraste(paleta.destaque, token(fundo)[modo])).toBeGreaterThanOrEqual(AA_TEXTO);
        }
      });
    }
  }
});

describe("contraste dos tokens neutros", () => {
  const pares: [string, string][] = [
    ["text", "page"], ["text", "surface"], ["text", "hover"], ["text", "selected"],
    ["muted", "page"], ["muted", "surface"], ["muted", "hover"], ["muted", "selected"],
    ["subtle", "page"], ["subtle", "surface"], ["subtle", "hover"],
    ["primary-contrast", "primary"], ["primary-contrast", "primary-hover"],
    ["success", "success-bg"], ["warning-text", "warning-bg"], ["danger", "danger-bg"], ["info", "info-bg"],
    ["danger", "surface"], ["success", "surface"], ["marca", "surface"], ["marca", "selected"],
    ["marca-texto", "marca-fundo"], ["ticket-tinta", "ticket"], ["ticket-tinta", "ticket-claro"],
    ...["blue", "purple", "magenta", "red", "orange", "yellow", "green", "teal"].map(
      (cor): [string, string] => [`pessoa-${cor}`, `pessoa-${cor}-bg`],
    ),
  ];
  for (const modo of MODOS) {
    it.each(pares)(`${modo}: %s sobre %s`, (a, b) => {
      expect(contraste(token(a)[modo], token(b)[modo])).toBeGreaterThanOrEqual(AA_TEXTO);
    });
    it(`${modo}: branco sobre o botão de perigo`, () => {
      expect(contraste("#FFFFFF", token("danger-solid")[modo])).toBeGreaterThanOrEqual(AA_TEXTO);
    });
    it(`${modo}: borda de controle visível`, () => {
      expect(contraste(token("border-forte")[modo], token("surface")[modo])).toBeGreaterThanOrEqual(AA_INTERFACE);
    });
  }
});

describe("estiloDoTema", () => {
  it("usa light-dark com as duas paletas", () => {
    const estilo = estiloDoTema("teal") as Record<string, string>;
    expect(estilo["--negocio-fundo"]).toBe(`light-dark(${TEMAS_NEGOCIO.teal.claro.fundo}, ${TEMAS_NEGOCIO.teal.escuro.fundo})`);
  });
  it("cai no azul com valor desconhecido", () => {
    expect(chaveDoTema("desconhecida")).toBe("blue");
    expect(chaveDoTema(undefined)).toBe("blue");
  });
});
