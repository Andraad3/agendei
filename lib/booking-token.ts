import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Token assinado do link de cancelar/remarcar (T7). Sem login: quem tem o link prova
 * que recebeu o e-mail da reserva.
 *
 * Formato: `<corpo>.<assinatura>`, ambos base64url sem padding.
 *   * corpo: JSON `{ "b": "<bookingId>", "e": <expiresAt em ms> }`
 *   * assinatura: HMAC-SHA256 do corpo (texto exato), com o segredo do servidor.
 *
 * `expiresAt` é o início do atendimento: a partir desse instante o link não serve mais.
 * Como uma remarcação muda o horário, a página também confere o horário atual da
 * reserva no banco; o token só limita a validade do link antigo.
 *
 * Função pura: não lê o relógio nem o banco. O segredo entra como parâmetro.
 */

export type TokenMotivo = "malformed" | "bad_signature" | "expired";

export type VerificacaoToken = { ok: true; bookingId: string } | { ok: false; reason: TokenMotivo };

export type DadosToken = { bookingId: string; expiresAt: Date };

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Segredo fixo usado só em desenvolvimento quando BOOKING_TOKEN_SECRET não existe. */
const SEGREDO_DEV = "agendei-dev-only-nao-usar-em-producao";

function assinar(corpo: string, segredo: string): Buffer {
  return createHmac("sha256", segredo).update(corpo, "utf8").digest();
}

export function signBookingToken({ bookingId, expiresAt }: DadosToken, secret: string): string {
  if (!UUID.test(bookingId)) {
    throw new RangeError("bookingId precisa ser um uuid");
  }
  const ms = expiresAt.getTime();
  if (!Number.isFinite(ms)) {
    throw new RangeError("expiresAt inválido");
  }
  if (secret.length === 0) {
    throw new Error("segredo do token vazio");
  }
  const corpo = Buffer.from(JSON.stringify({ b: bookingId, e: ms }), "utf8").toString("base64url");
  return `${corpo}.${assinar(corpo, secret).toString("base64url")}`;
}

export function verifyBookingToken(token: string, secret: string, now: Date): VerificacaoToken {
  const malformado: VerificacaoToken = { ok: false, reason: "malformed" };
  if (typeof token !== "string") return malformado;

  const partes = token.split(".");
  if (partes.length !== 2) return malformado;
  const [corpo, assinatura] = partes;
  if (!BASE64URL.test(corpo) || !BASE64URL.test(assinatura)) return malformado;

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8"));
  } catch {
    return malformado;
  }
  if (typeof payload !== "object" || payload === null) return malformado;
  const { b, e } = payload as { b?: unknown; e?: unknown };
  if (typeof b !== "string" || !UUID.test(b)) return malformado;
  if (typeof e !== "number" || !Number.isFinite(e)) return malformado;

  // Assinatura antes de qualquer outra decisão: um corpo adulterado nunca chega à validade.
  const esperada = assinar(corpo, secret);
  const recebida = Buffer.from(assinatura, "base64url");
  if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) {
    return { ok: false, reason: "bad_signature" };
  }

  if (now.getTime() >= e) return { ok: false, reason: "expired" };
  return { ok: true, bookingId: b };
}

let avisoEmitido = false;

/**
 * Segredo do token. Em produção, sem BOOKING_TOKEN_SECRET, lança erro (nunca assinar
 * com um segredo conhecido). Fora de produção, usa um fallback fixo e avisa uma vez.
 */
export function obterSegredoDoToken(
  env: NodeJS.ProcessEnv = process.env,
  avisar: (mensagem: string) => void = (m) => console.warn(m),
): string {
  const segredo = env.BOOKING_TOKEN_SECRET;
  if (segredo) return segredo;
  if (env.NODE_ENV === "production") {
    throw new Error("BOOKING_TOKEN_SECRET não definido: obrigatório em produção");
  }
  if (!avisoEmitido) {
    avisoEmitido = true;
    avisar("[booking-token] BOOKING_TOKEN_SECRET ausente: usando segredo fixo de desenvolvimento.");
  }
  return SEGREDO_DEV;
}
