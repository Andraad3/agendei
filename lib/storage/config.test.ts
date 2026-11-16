import { describe, expect, it } from "vitest";
import { ErroConfigArmazenamento, lerConfigArmazenamento } from "./config";

const R2_COMPLETO = {
  STORAGE_DRIVER: "r2",
  R2_ACCOUNT_ID: "conta123",
  R2_ACCESS_KEY_ID: "chave",
  R2_SECRET_ACCESS_KEY: "segredo",
  R2_BUCKET: "agendei-fotos",
  R2_PUBLIC_URL: "https://fotos.exemplo.com.br/",
};

describe("lerConfigArmazenamento", () => {
  it("padrão é o driver local em .data/uploads", () => {
    expect(lerConfigArmazenamento({})).toEqual({ driver: "local", dir: ".data/uploads" });
  });

  it("aceita STORAGE_LOCAL_DIR", () => {
    expect(lerConfigArmazenamento({ STORAGE_LOCAL_DIR: "/data/uploads" })).toEqual({
      driver: "local",
      dir: "/data/uploads",
    });
  });

  it("r2 com tudo preenchido, sem barra final na URL pública", () => {
    expect(lerConfigArmazenamento(R2_COMPLETO)).toEqual({
      driver: "r2",
      accountId: "conta123",
      accessKeyId: "chave",
      secretAccessKey: "segredo",
      bucket: "agendei-fotos",
      publicUrl: "https://fotos.exemplo.com.br",
    });
  });

  it("r2 sem variáveis falha cedo e lista o que falta", () => {
    expect(() => lerConfigArmazenamento({ STORAGE_DRIVER: "r2" })).toThrow(ErroConfigArmazenamento);
    try {
      lerConfigArmazenamento({ STORAGE_DRIVER: "r2" });
    } catch (err) {
      const mensagem = (err as Error).message;
      expect(mensagem).toContain("R2_ACCOUNT_ID");
      expect(mensagem).toContain("R2_SECRET_ACCESS_KEY");
      expect(mensagem).toContain("R2_PUBLIC_URL");
    }
  });

  it("valor vazio no .env conta como ausente", () => {
    expect(() => lerConfigArmazenamento({ ...R2_COMPLETO, R2_BUCKET: "   " })).toThrow(/R2_BUCKET/);
  });

  it("R2_PUBLIC_URL precisa ser uma URL", () => {
    expect(() => lerConfigArmazenamento({ ...R2_COMPLETO, R2_PUBLIC_URL: "fotos" })).toThrow(/R2_PUBLIC_URL/);
  });

  it("driver desconhecido é recusado", () => {
    expect(() => lerConfigArmazenamento({ STORAGE_DRIVER: "s3" })).toThrow(ErroConfigArmazenamento);
  });
});
