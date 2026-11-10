import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { obterSegredoDoToken, signBookingToken, verifyBookingToken } from "./booking-token";

const SEGREDO = "segredo-de-teste";
const ID = randomUUID();
const INICIO = new Date("2026-12-01T13:00:00.000Z");
const ANTES = new Date("2026-12-01T12:00:00.000Z");
const DEPOIS = new Date("2026-12-01T13:00:01.000Z");

/** Troca o corpo do token mantendo a assinatura original (adulteração). */
function trocarCorpo(token: string, novo: object): string {
  const [, assinatura] = token.split(".");
  return `${Buffer.from(JSON.stringify(novo), "utf8").toString("base64url")}.${assinatura}`;
}

describe("signBookingToken / verifyBookingToken", () => {
  it("token válido devolve o id da reserva", () => {
    const token = signBookingToken({ bookingId: ID, expiresAt: INICIO }, SEGREDO);
    expect(verifyBookingToken(token, SEGREDO, ANTES)).toEqual({ ok: true, bookingId: ID });
  });

  it("aceita o instante exato antes do início (até o início, exclusive)", () => {
    const token = signBookingToken({ bookingId: ID, expiresAt: INICIO }, SEGREDO);
    const um_ms_antes = new Date(INICIO.getTime() - 1);
    expect(verifyBookingToken(token, SEGREDO, um_ms_antes).ok).toBe(true);
  });

  it("assinatura alterada é rejeitada", () => {
    const token = signBookingToken({ bookingId: ID, expiresAt: INICIO }, SEGREDO);
    const [corpo, assinatura] = token.split(".");
    const trocada = (assinatura[0] === "A" ? "B" : "A") + assinatura.slice(1);
    expect(verifyBookingToken(`${corpo}.${trocada}`, SEGREDO, ANTES)).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("payload alterado é rejeitado (outra reserva com a mesma assinatura)", () => {
    const token = signBookingToken({ bookingId: ID, expiresAt: INICIO }, SEGREDO);
    const outra = randomUUID();
    const adulterado = trocarCorpo(token, { b: outra, e: INICIO.getTime() });
    expect(verifyBookingToken(adulterado, SEGREDO, ANTES)).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("validade estendida no payload é rejeitada", () => {
    const token = signBookingToken({ bookingId: ID, expiresAt: INICIO }, SEGREDO);
    const estendido = trocarCorpo(token, { b: ID, e: INICIO.getTime() + 86_400_000 });
    expect(verifyBookingToken(estendido, SEGREDO, DEPOIS)).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("depois do início do atendimento o token é expirado", () => {
    const token = signBookingToken({ bookingId: ID, expiresAt: INICIO }, SEGREDO);
    expect(verifyBookingToken(token, SEGREDO, INICIO)).toEqual({ ok: false, reason: "expired" });
    expect(verifyBookingToken(token, SEGREDO, DEPOIS)).toEqual({ ok: false, reason: "expired" });
  });

  it("assinatura inválida tem precedência sobre expiração", () => {
    const token = signBookingToken({ bookingId: ID, expiresAt: INICIO }, SEGREDO);
    const [corpo] = token.split(".");
    expect(verifyBookingToken(`${corpo}.abc`, SEGREDO, DEPOIS)).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("segredo errado é rejeitado", () => {
    const token = signBookingToken({ bookingId: ID, expiresAt: INICIO }, SEGREDO);
    expect(verifyBookingToken(token, "outro-segredo", ANTES)).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  describe("malformado", () => {
    const token = () => signBookingToken({ bookingId: ID, expiresAt: INICIO }, SEGREDO);
    const casos: [string, () => string][] = [
      ["string vazia", () => ""],
      ["sem ponto", () => "abcdef"],
      ["ponto demais", () => `${token()}.extra`],
      ["caracteres fora do base64url", () => `${token().split(".")[0]}+/=.x`],
      ["corpo que não é JSON", () => `${Buffer.from("não é json").toString("base64url")}.abc`],
      ["JSON sem bookingId", () => trocarCorpo(token(), { e: INICIO.getTime() })],
      ["bookingId que não é uuid", () => trocarCorpo(token(), { b: "reserva-1", e: INICIO.getTime() })],
      ["expiração que não é número", () => trocarCorpo(token(), { b: ID, e: "amanhã" })],
    ];
    for (const [nome, gerar] of casos) {
      it(nome, () => {
        expect(verifyBookingToken(gerar(), SEGREDO, ANTES)).toEqual({ ok: false, reason: "malformed" });
      });
    }

    it("valor que não é string", () => {
      expect(verifyBookingToken(undefined as unknown as string, SEGREDO, ANTES)).toEqual({
        ok: false,
        reason: "malformed",
      });
    });
  });

  it("signBookingToken recusa id que não é uuid e data inválida", () => {
    expect(() => signBookingToken({ bookingId: "x", expiresAt: INICIO }, SEGREDO)).toThrow(RangeError);
    expect(() => signBookingToken({ bookingId: ID, expiresAt: new Date("lixo") }, SEGREDO)).toThrow(RangeError);
  });
});

describe("obterSegredoDoToken", () => {
  it("usa BOOKING_TOKEN_SECRET quando definido", () => {
    expect(obterSegredoDoToken({ BOOKING_TOKEN_SECRET: "abc", NODE_ENV: "production" })).toBe("abc");
  });

  it("em produção sem a variável, lança erro", () => {
    expect(() => obterSegredoDoToken({ NODE_ENV: "production" })).toThrow(/BOOKING_TOKEN_SECRET/);
  });

  it("fora de produção sem a variável, usa o fallback e avisa", () => {
    const avisos: string[] = [];
    const segredo = obterSegredoDoToken({ NODE_ENV: "development" }, (m) => avisos.push(m));
    expect(segredo.length).toBeGreaterThan(0);
    expect(avisos.length).toBeLessThanOrEqual(1);
  });
});
