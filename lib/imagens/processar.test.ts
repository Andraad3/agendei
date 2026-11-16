import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  ErroImagem,
  LADO_FOTO_PX,
  MENSAGEM_FORMATO,
  TAMANHO_MAXIMO_FOTO_BYTES,
  processarFotoDePerfil,
} from "./processar";

// Imagens geradas aqui mesmo (nada de arquivo binário no repositório).
async function jpeg(largura = 800, altura = 600): Promise<Buffer> {
  return sharp({ create: { width: largura, height: altura, channels: 3, background: "#2563eb" } }).jpeg().toBuffer();
}

async function png(largura = 300, altura = 200): Promise<Buffer> {
  return sharp({ create: { width: largura, height: altura, channels: 4, background: "#16a34a" } }).png().toBuffer();
}

async function webp(largura = 300, altura = 300): Promise<Buffer> {
  return sharp({ create: { width: largura, height: altura, channels: 3, background: "#9333ea" } }).webp().toBuffer();
}

async function erroDe(promessa: Promise<unknown>): Promise<ErroImagem> {
  try {
    await promessa;
  } catch (err) {
    if (err instanceof ErroImagem) return err;
    throw err;
  }
  throw new Error("esperava ErroImagem");
}

describe("processarFotoDePerfil: formatos", () => {
  it.each([
    ["JPEG", () => jpeg()],
    ["PNG", () => png()],
    ["WebP", () => webp()],
  ])("aceita %s e devolve WebP 512×512", async (_, gerar) => {
    const saida = await processarFotoDePerfil(await gerar());
    const metadados = await sharp(saida).metadata();
    expect(metadados.format).toBe("webp");
    expect(metadados.width).toBe(LADO_FOTO_PX);
    expect(metadados.height).toBe(LADO_FOTO_PX);
  });

  it("recusa SVG (pode carregar script), mesmo com extensão e MIME de imagem", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>');
    const erro = await erroDe(processarFotoDePerfil(svg));
    expect(erro.codigo).toBe("formato");
    expect(erro.message).toBe(MENSAGEM_FORMATO);
  });

  it("recusa texto que só finge ser imagem", async () => {
    const erro = await erroDe(processarFotoDePerfil(Buffer.from("foto.jpg, eu juro")));
    expect(erro.codigo).toBe("formato");
  });

  it("recusa arquivo vazio", async () => {
    const erro = await erroDe(processarFotoDePerfil(new Uint8Array()));
    expect(erro.codigo).toBe("formato");
  });

  it("recusa JPEG truncado (cabeçalho válido, dados quebrados) como corrompido", async () => {
    const original = await jpeg(400, 400);
    const cortado = original.subarray(0, Math.floor(original.length / 3));
    const erro = await erroDe(processarFotoDePerfil(cortado));
    expect(["corrompida", "formato"]).toContain(erro.codigo);
  });
});

describe("processarFotoDePerfil: tamanho e pixels", () => {
  it("recusa acima de 5 MB sem tentar decodificar", async () => {
    const grande = new Uint8Array(TAMANHO_MAXIMO_FOTO_BYTES + 1);
    const erro = await erroDe(processarFotoDePerfil(grande));
    expect(erro.codigo).toBe("tamanho");
    expect(erro.message).toBe("Envie uma imagem JPG, PNG ou WebP de até 5 MB.");
  });

  it("aceita exatamente 5 MB (o limite é inclusivo)", async () => {
    const conteudo = await jpeg(64, 64);
    const preenchido = new Uint8Array(TAMANHO_MAXIMO_FOTO_BYTES);
    preenchido.set(conteudo);
    // Arquivo com lixo no fim: o decodificador ignora o que vem depois do JPEG.
    await expect(processarFotoDePerfil(preenchido)).resolves.toBeInstanceOf(Buffer);
  });

  it("recusa imagem com pixels acima do limite (teste com limite pequeno; produção: 40 MP)", async () => {
    const erro = await erroDe(processarFotoDePerfil(await jpeg(800, 600), { limitePixels: 100_000 }));
    expect(erro.codigo).toBe("pixels");
    expect(erro.message).toContain("40 megapixels");
  });
});

describe("processarFotoDePerfil: orientação e metadados", () => {
  it("aplica a orientação EXIF antes do recorte", async () => {
    // Metade esquerda vermelha, direita azul. Com orientação 6 (girar 90° no sentido horário) a
    // imagem exibida tem as mesmas cores que a versão já girada.
    const faixa = await sharp({
      create: { width: 300, height: 100, channels: 3, background: "#ff0000" },
    })
      .composite([{ input: await sharp({ create: { width: 150, height: 100, channels: 3, background: "#0000ff" } }).png().toBuffer(), left: 150, top: 0 }])
      .png()
      .toBuffer();

    const comOrientacao = await sharp(faixa).withMetadata({ orientation: 6 }).png().toBuffer();
    const jaGirada = await sharp(faixa).rotate(90).png().toBuffer();

    const saidaA = await processarFotoDePerfil(comOrientacao);
    const saidaB = await processarFotoDePerfil(jaGirada);
    const pixelsA = await sharp(saidaA).raw().toBuffer();
    const pixelsB = await sharp(saidaB).raw().toBuffer();
    expect(pixelsA.equals(pixelsB)).toBe(true);
  });

  it("remove EXIF e GPS: a entrada tem metadados, a saída não", async () => {
    const comGps = await sharp(await jpeg(300, 200))
      .withExif({
        IFD0: { Copyright: "teste", Make: "Câmera de teste" },
        IFD3: {
          GPSLatitudeRef: "S",
          GPSLatitude: "23/1 33/1 0/1",
          GPSLongitudeRef: "W",
          GPSLongitude: "46/1 38/1 0/1",
        },
      })
      .jpeg()
      .toBuffer();

    expect((await sharp(comGps).metadata()).exif).toBeDefined();

    const saida = await processarFotoDePerfil(comGps);
    const metadados = await sharp(saida).metadata();
    expect(metadados.exif).toBeUndefined();
    expect(saida.includes(Buffer.from("GPSLatitude"))).toBe(false);
    expect(saida.includes(Buffer.from("Câmera de teste"))).toBe(false);
  });
});
