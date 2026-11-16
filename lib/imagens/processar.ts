/**
 * Processamento das fotos de perfil. O servidor nunca grava a imagem original: ela é validada
 * pelo CONTEÚDO (sharp lê o cabeçalho), não pela extensão nem pelo MIME que o navegador manda,
 * e sai como WebP 512×512, recortada no centro, sem metadados (EXIF, GPS, perfil de cor).
 */
import sharp, { type Metadata } from "sharp";

/** Tamanho máximo do arquivo enviado. */
export const TAMANHO_MAXIMO_FOTO_BYTES = 5 * 1024 * 1024;
/** Pixels máximos da imagem de entrada (decodificar mais que isso é recusado). */
export const LIMITE_PIXELS_FOTO = 40_000_000;
export const LADO_FOTO_PX = 512;
export const QUALIDADE_WEBP = 82;

const FORMATOS_ACEITOS = new Set(["jpeg", "png", "webp"]);

export const MENSAGEM_FORMATO = "Envie uma imagem JPG, PNG ou WebP de até 5 MB.";
export const MENSAGEM_PIXELS = "Essa imagem tem resolução alta demais. Envie uma foto de até 40 megapixels.";

export type CodigoErroImagem = "tamanho" | "formato" | "corrompida" | "pixels";

/** Erro de validação da imagem; `message` já está em português para o formulário. */
export class ErroImagem extends Error {
  readonly codigo: CodigoErroImagem;

  constructor(codigo: CodigoErroImagem, mensagem: string) {
    super(mensagem);
    this.name = "ErroImagem";
    this.codigo = codigo;
  }
}

export type OpcoesProcessamento = {
  /** Só para testes: troca o limite de pixels por um valor pequeno. */
  limitePixels?: number;
};

/**
 * Valida e reprocessa uma foto enviada. Devolve o WebP de 512×512 sem metadados. Lança `ErroImagem`
 * se o arquivo é grande demais, não é JPEG/PNG/WebP de verdade ou tem resolução alta demais.
 */
export async function processarFotoDePerfil(
  entrada: Uint8Array,
  opcoes: OpcoesProcessamento = {},
): Promise<Buffer> {
  const limitePixels = opcoes.limitePixels ?? LIMITE_PIXELS_FOTO;

  if (entrada.byteLength > TAMANHO_MAXIMO_FOTO_BYTES) {
    throw new ErroImagem("tamanho", MENSAGEM_FORMATO);
  }

  const buffer = Buffer.from(entrada.buffer, entrada.byteOffset, entrada.byteLength);
  const metadados = await lerMetadados(buffer);
  if (!metadados.format || !FORMATOS_ACEITOS.has(metadados.format)) {
    throw new ErroImagem("formato", MENSAGEM_FORMATO);
  }
  if (!metadados.width || !metadados.height) {
    throw new ErroImagem("corrompida", MENSAGEM_FORMATO);
  }
  if (metadados.width * metadados.height > limitePixels) {
    throw new ErroImagem("pixels", MENSAGEM_PIXELS);
  }

  try {
    return await sharp(buffer, { limitInputPixels: limitePixels })
      // rotate() aplica a orientação EXIF antes do recorte; sem argumentos, sharp não mantém metadados.
      .rotate()
      .resize(LADO_FOTO_PX, LADO_FOTO_PX, { fit: "cover", position: "centre" })
      .webp({ quality: QUALIDADE_WEBP })
      .toBuffer();
  } catch {
    throw new ErroImagem("corrompida", MENSAGEM_FORMATO);
  }
}

/** Metadados do cabeçalho; arquivo que o sharp não reconhece vira objeto vazio (formato desconhecido). */
async function lerMetadados(buffer: Buffer): Promise<Partial<Metadata>> {
  try {
    return await sharp(buffer).metadata();
  } catch {
    return {};
  }
}
