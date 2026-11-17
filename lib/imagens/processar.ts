/**
 * Processamento das fotos. O servidor nunca grava a imagem original: ela é validada pelo CONTEÚDO
 * (sharp lê o cabeçalho), não pela extensão nem pelo MIME que o navegador manda, e sai como WebP
 * sem metadados (EXIF, GPS, perfil de cor). Dois perfis:
 *
 *   perfil   (E2): 512×512, recortada no centro. Logo, foto de profissional.
 *   galeria  (E3): proporção preservada, lado maior até 1600 px (sem ampliar). Fotos dos serviços.
 *   banner   (E4): proporção preservada, lado maior até 2000 px (sem ampliar). Fundo da página
 *                  pública; devolve também a cor média (placeholder enquanto a foto carrega).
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

/** Lado maior da foto de galeria (E3). Imagens menores não são ampliadas. */
export const LADO_GALERIA_PX = 1600;

/** Foto de galeria pronta para gravar: WebP sem metadados e as dimensões reais (para o layout). */
export type FotoGaleriaProcessada = { buffer: Buffer; width: number; height: number };

/**
 * Valida e reprocessa uma foto enviada. Devolve o WebP de 512×512 sem metadados. Lança `ErroImagem`
 * se o arquivo é grande demais, não é JPEG/PNG/WebP de verdade ou tem resolução alta demais.
 */
export async function processarFotoDePerfil(
  entrada: Uint8Array,
  opcoes: OpcoesProcessamento = {},
): Promise<Buffer> {
  const limitePixels = opcoes.limitePixels ?? LIMITE_PIXELS_FOTO;
  const buffer = await validarEntrada(entrada, limitePixels);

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

/**
 * Foto de galeria (E3): mesma validação do perfil, mas sem recorte. A imagem cabe em 1600×1600
 * (fit inside, sem ampliar), então a proporção original fica. Devolve as dimensões reais, que a
 * página pública usa para reservar o espaço da imagem (sem salto de layout).
 */
export async function processarFotoDeGaleria(
  entrada: Uint8Array,
  opcoes: OpcoesProcessamento = {},
): Promise<FotoGaleriaProcessada> {
  const limitePixels = opcoes.limitePixels ?? LIMITE_PIXELS_FOTO;
  const buffer = await validarEntrada(entrada, limitePixels);

  try {
    const { data, info } = await sharp(buffer, { limitInputPixels: limitePixels })
      .rotate()
      .resize(LADO_GALERIA_PX, LADO_GALERIA_PX, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: QUALIDADE_WEBP })
      .toBuffer({ resolveWithObject: true });
    return { buffer: data, width: info.width, height: info.height };
  } catch {
    throw new ErroImagem("corrompida", MENSAGEM_FORMATO);
  }
}

/** Tamanho, formato (pelo cabeçalho), dimensões e pixels. Devolve os bytes como Buffer. */
async function validarEntrada(entrada: Uint8Array, limitePixels: number): Promise<Buffer> {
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
  return buffer;
}

/** Metadados do cabeçalho; arquivo que o sharp não reconhece vira objeto vazio (formato desconhecido). */
async function lerMetadados(buffer: Buffer): Promise<Partial<Metadata>> {
  try {
    return await sharp(buffer).metadata();
  } catch {
    return {};
  }
}

/** Lado maior do banner de fundo (E4). Imagens menores não são ampliadas. */
export const LADO_BANNER_PX = 2000;
/** Qualidade do WebP do banner: um pouco menor que a das fotos, o fundo fica bem mesmo assim. */
export const QUALIDADE_BANNER_WEBP_FUNDO = 78;

/** Banner pronto para gravar: WebP sem metadados, dimensões reais e a cor média em #rrggbb. */
export type BannerProcessado = { buffer: Buffer; width: number; height: number; tint: string };

/**
 * Banner de fundo (E4): mesma validação das fotos (conteúdo, não nome; até 5 MB; limite de pixels),
 * sem recorte e com o lado maior em até 2000 px. A cor média vem da própria imagem já reprocessada,
 * então o placeholder da página é a mesma cor que a foto mostra.
 */
export async function processarBanner(
  entrada: Uint8Array,
  opcoes: OpcoesProcessamento = {},
): Promise<BannerProcessado> {
  const limitePixels = opcoes.limitePixels ?? LIMITE_PIXELS_FOTO;
  const buffer = await validarEntrada(entrada, limitePixels);

  let processado: { data: Buffer; info: { width: number; height: number } };
  try {
    processado = await sharp(buffer, { limitInputPixels: limitePixels })
      .rotate()
      .resize(LADO_BANNER_PX, LADO_BANNER_PX, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: QUALIDADE_BANNER_WEBP_FUNDO })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new ErroImagem("corrompida", MENSAGEM_FORMATO);
  }

  const tint = await corMedia(processado.data);
  return { buffer: processado.data, width: processado.info.width, height: processado.info.height, tint };
}

/** Cor média da imagem (canais RGB, sem alfa) no formato #rrggbb. */
export async function corMedia(imagem: Buffer): Promise<string> {
  const { channels } = await sharp(imagem).removeAlpha().stats();
  return hexDaCor(channels[0].mean, channels[1].mean, channels[2].mean);
}

/** Converte canais 0–255 (aceita decimais) em #rrggbb minúsculo. Função pura, testável. */
export function hexDaCor(r: number, g: number, b: number): string {
  const canal = (valor: number) => Math.min(255, Math.max(0, Math.round(valor))).toString(16).padStart(2, "0");
  return `#${canal(r)}${canal(g)}${canal(b)}`;
}
