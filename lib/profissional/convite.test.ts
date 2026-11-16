import { describe, expect, it } from "vitest";
import {
  CONVITE_VALIDADE_DIAS,
  gerarTokenConvite,
  hashTokenConvite,
  montarLinkDoConvite,
  tokenDeConviteValido,
  validadeDoConvite,
} from "./convite";

describe("convite de profissional: token", () => {
  it("token: 32 bytes em base64url (43 caracteres) e aleatório", () => {
    const a = gerarTokenConvite();
    const b = gerarTokenConvite();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
    expect(tokenDeConviteValido(a)).toBe(true);
  });

  it("tokenDeConviteValido recusa formatos errados", () => {
    expect(tokenDeConviteValido("")).toBe(false);
    expect(tokenDeConviteValido("curto")).toBe(false);
    expect(tokenDeConviteValido("a".repeat(44))).toBe(false);
    expect(tokenDeConviteValido(`${"a".repeat(42)}+`)).toBe(false);
  });

  it("hash: sha256 em hex (64 caracteres), determinístico e diferente do token", () => {
    const token = gerarTokenConvite();
    const hash = hashTokenConvite(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashTokenConvite(token)).toBe(hash);
    expect(hash).not.toContain(token);
    expect(hashTokenConvite(`${token}x`)).not.toBe(hash);
  });
});

describe("convite de profissional: validade", () => {
  it("a validade é de 7 dias a partir de agora", () => {
    expect(CONVITE_VALIDADE_DIAS).toBe(7);
    const agora = new Date("2026-11-16T12:00:00Z");
    expect(validadeDoConvite(agora).toISOString()).toBe("2026-11-23T12:00:00.000Z");
  });

  it("não muda o Date recebido", () => {
    const agora = new Date("2026-11-16T12:00:00Z");
    validadeDoConvite(agora);
    expect(agora.toISOString()).toBe("2026-11-16T12:00:00.000Z");
  });
});

describe("convite de profissional: link", () => {
  it("monta ${APP_URL}/convite/<token>", () => {
    expect(montarLinkDoConvite("https://agendei.app", "abc_DEF-123")).toBe(
      "https://agendei.app/convite/abc_DEF-123",
    );
  });

  it("tira barras finais da origem, sem duplicar", () => {
    expect(montarLinkDoConvite("http://localhost:3000///", "tok")).toBe("http://localhost:3000/convite/tok");
  });
});
