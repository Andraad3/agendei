import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { Armazenamento } from "@/lib/storage/tipos";
import { chaveDaFotoDoNegocio } from "@/lib/storage/chave";
import { enviarFotoDePerfil, MENSAGEM_ERRO_ARMAZENAMENTO, MENSAGEM_NAO_ENCONTRADO } from "./envio";

const NEGOCIO = "11111111-2222-4333-8444-555555555555";
const silencioso = () => {};

/** Armazenamento em memória: registra o que foi gravado e apagado. */
function armazenamentoFalso(opcoes: { falhaPut?: boolean } = {}) {
  const gravados = new Map<string, { body: Buffer; contentType: string }>();
  const apagados: string[] = [];
  const armazenamento: Armazenamento = {
    driver: "local",
    async put(key, body, contentType) {
      if (opcoes.falhaPut) throw new Error("disco cheio");
      gravados.set(key, { body, contentType });
    },
    async delete(key) {
      apagados.push(key);
      gravados.delete(key);
    },
    publicUrl: (key) => `/arquivos/${key}`,
  };
  return { armazenamento, gravados, apagados };
}

async function arquivoJpeg(): Promise<File> {
  const bytes = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#f97316" } }).jpeg().toBuffer();
  return new File([new Uint8Array(bytes)], "qualquer-nome.exe", { type: "text/plain" });
}

describe("enviarFotoDePerfil", () => {
  it("grava a foto processada (WebP) com a key do servidor e troca no banco", async () => {
    const { armazenamento, gravados } = armazenamentoFalso();
    const trocas: string[] = [];
    const chave = chaveDaFotoDoNegocio(NEGOCIO);

    const resultado = await enviarFotoDePerfil({
      arquivo: await arquivoJpeg(),
      armazenamento,
      gerarChave: () => chave,
      trocar: async (novaKey) => (trocas.push(novaKey), true),
      registrar: silencioso,
    });

    expect(resultado).toEqual({ ok: true, message: "Foto atualizada." });
    expect(trocas).toEqual([chave]);
    const gravado = gravados.get(chave);
    expect(gravado?.contentType).toBe("image/webp");
    expect((await sharp(gravado!.body).metadata()).format).toBe("webp");
  });

  it("não confia no nome nem no MIME do cliente: arquivo que não é imagem não é gravado", async () => {
    const { armazenamento, gravados } = armazenamentoFalso();
    const falso = new File(["<script>alert(1)</script>"], "foto.jpg", { type: "image/jpeg" });

    const resultado = await enviarFotoDePerfil({
      arquivo: falso,
      armazenamento,
      gerarChave: () => chaveDaFotoDoNegocio(NEGOCIO),
      trocar: async () => true,
      registrar: silencioso,
    });

    expect(resultado).toEqual({ ok: false, message: "Envie uma imagem JPG, PNG ou WebP de até 5 MB." });
    expect(gravados.size).toBe(0);
  });

  it("sem arquivo (campo vazio ou texto) devolve a mensagem de formato", async () => {
    const { armazenamento } = armazenamentoFalso();
    for (const arquivo of [null, "texto", new File([], "vazio.png")]) {
      const resultado = await enviarFotoDePerfil({
        arquivo,
        armazenamento,
        gerarChave: () => chaveDaFotoDoNegocio(NEGOCIO),
        trocar: async () => true,
        registrar: silencioso,
      });
      expect(resultado.ok).toBe(false);
    }
  });

  it("se a troca no banco falha, apaga a key nova (sem órfã) e devolve mensagem genérica", async () => {
    const { armazenamento, gravados, apagados } = armazenamentoFalso();
    const chave = chaveDaFotoDoNegocio(NEGOCIO);

    const resultado = await enviarFotoDePerfil({
      arquivo: await arquivoJpeg(),
      armazenamento,
      gerarChave: () => chave,
      trocar: async () => {
        throw new Error("permission denied for table staff");
      },
      registrar: silencioso,
    });

    expect(resultado).toEqual({ ok: false, message: MENSAGEM_ERRO_ARMAZENAMENTO });
    expect(apagados).toEqual([chave]);
    expect(gravados.size).toBe(0);
  });

  it("se o cadastro não é do usuário (troca devolve false), apaga a key nova", async () => {
    const { armazenamento, apagados } = armazenamentoFalso();
    const chave = chaveDaFotoDoNegocio(NEGOCIO);

    const resultado = await enviarFotoDePerfil({
      arquivo: await arquivoJpeg(),
      armazenamento,
      gerarChave: () => chave,
      trocar: async () => false,
      registrar: silencioso,
    });

    expect(resultado).toEqual({ ok: false, message: MENSAGEM_NAO_ENCONTRADO });
    expect(apagados).toEqual([chave]);
  });

  it("falha ao gravar no armazenamento não troca nada no banco", async () => {
    const { armazenamento } = armazenamentoFalso({ falhaPut: true });
    let trocou = false;

    const resultado = await enviarFotoDePerfil({
      arquivo: await arquivoJpeg(),
      armazenamento,
      gerarChave: () => chaveDaFotoDoNegocio(NEGOCIO),
      trocar: async () => ((trocou = true), true),
      registrar: silencioso,
    });

    expect(resultado.ok).toBe(false);
    expect(trocou).toBe(false);
  });
});
