import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { criarArmazenamentoLocal } from "./local";

const NEGOCIO = "11111111-2222-4333-8444-555555555555";
const ID = "00000000-0000-4000-8000-000000000001";
const KEY = `negocios/${NEGOCIO}/perfil/${ID}.webp`;

// Diretório dentro do repositório (coberto pelo .gitignore em .data/): cada teste tem o seu.
let diretorio: string;

beforeEach(() => {
  diretorio = join(process.cwd(), ".data", `teste-${randomUUID()}`);
});

afterEach(async () => {
  await rm(diretorio, { recursive: true, force: true });
});

describe("driver local", () => {
  it("grava e lê de volta, com URL /arquivos/<key>", async () => {
    const armazenamento = criarArmazenamentoLocal(diretorio);
    await armazenamento.put(KEY, Buffer.from("conteudo"), "image/webp");

    expect((await armazenamento.ler(KEY))?.toString()).toBe("conteudo");
    expect(armazenamento.publicUrl(KEY)).toBe(`/arquivos/${KEY}`);
    expect(armazenamento.driver).toBe("local");
  });

  it("delete apaga e é idempotente (apagar de novo não é erro)", async () => {
    const armazenamento = criarArmazenamentoLocal(diretorio);
    await armazenamento.put(KEY, Buffer.from("x"), "image/webp");
    await armazenamento.delete(KEY);
    expect(await armazenamento.ler(KEY)).toBeNull();
    await expect(armazenamento.delete(KEY)).resolves.toBeUndefined();
  });

  it("ler de key que não existe devolve null", async () => {
    expect(await criarArmazenamentoLocal(diretorio).ler(KEY)).toBeNull();
  });

  describe("path traversal", () => {
    const tentativas = [
      "../../../etc/passwd",
      `negocios/${NEGOCIO}/perfil/../../../../etc/passwd`,
      "/etc/passwd",
      `negocios/${NEGOCIO}/perfil/${ID}.webp/../../../segredo`,
      `negocios/${NEGOCIO}/perfil/%2e%2e/${ID}.webp`,
    ];

    it.each(tentativas)("ler recusa %s (devolve null, sem sair do diretório)", async (key) => {
      expect(await criarArmazenamentoLocal(diretorio).ler(key)).toBeNull();
    });

    it.each(tentativas)("put e delete recusam %s", async (key) => {
      const armazenamento = criarArmazenamentoLocal(diretorio);
      await expect(armazenamento.put(key, Buffer.from("x"), "image/webp")).rejects.toThrow(RangeError);
      await expect(armazenamento.delete(key)).rejects.toThrow(RangeError);
    });
  });
});
