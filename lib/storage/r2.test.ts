import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import { criarArmazenamentoR2, type ClienteS3 } from "./r2";
import type { ConfigArmazenamentoR2 } from "./config";

const CONFIG: ConfigArmazenamentoR2 = {
  driver: "r2",
  accountId: "conta123",
  accessKeyId: "chave",
  secretAccessKey: "segredo",
  bucket: "agendei-fotos",
  publicUrl: "https://fotos.exemplo.com.br",
};

const KEY = "negocios/11111111-2222-4333-8444-555555555555/perfil/00000000-0000-4000-8000-000000000001.webp";

/** Cliente falso: guarda os comandos enviados, sem rede. */
function clienteFalso() {
  const comandos: unknown[] = [];
  const cliente: ClienteS3 = {
    send: async (comando: unknown) => {
      comandos.push(comando);
      return {};
    },
  } as unknown as ClienteS3;
  return { cliente, comandos };
}

describe("driver r2", () => {
  it("put envia bucket, key, content type e cache imutável", async () => {
    const { cliente, comandos } = clienteFalso();
    const armazenamento = criarArmazenamentoR2(CONFIG, cliente);
    const corpo = Buffer.from("webp");

    await armazenamento.put(KEY, corpo, "image/webp");

    expect(comandos).toHaveLength(1);
    const comando = comandos[0] as PutObjectCommand;
    expect(comando).toBeInstanceOf(PutObjectCommand);
    expect(comando.input).toMatchObject({
      Bucket: "agendei-fotos",
      Key: KEY,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    });
    expect(comando.input.Body).toBe(corpo);
  });

  it("delete envia DeleteObject para o bucket e a key", async () => {
    const { cliente, comandos } = clienteFalso();
    await criarArmazenamentoR2(CONFIG, cliente).delete(KEY);

    const comando = comandos[0] as DeleteObjectCommand;
    expect(comando).toBeInstanceOf(DeleteObjectCommand);
    expect(comando.input).toEqual({ Bucket: "agendei-fotos", Key: KEY });
  });

  it("publicUrl é a base pública + / + key", () => {
    const armazenamento = criarArmazenamentoR2(CONFIG, clienteFalso().cliente);
    expect(armazenamento.publicUrl(KEY)).toBe(`https://fotos.exemplo.com.br/${KEY}`);
    expect(armazenamento.driver).toBe("r2");
  });

  it("erro do cliente sobe para quem chamou (o put não engole falha)", async () => {
    const cliente = { send: async () => Promise.reject(new Error("rede fora")) } as unknown as ClienteS3;
    await expect(criarArmazenamentoR2(CONFIG, cliente).put(KEY, Buffer.from("x"), "image/webp")).rejects.toThrow(
      "rede fora",
    );
  });
});
