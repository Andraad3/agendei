import { describe, expect, it } from "vitest";
import { gerarToken, hashToken, SESSION_COOKIE, SESSION_TTL_DIAS, tokenValido } from "./session";

describe("sessão: token e cookie (funções puras)", () => {
  it("token: 32 bytes em base64url (43 caracteres) e aleatório", () => {
    const a = gerarToken();
    const b = gerarToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
    expect(tokenValido(a)).toBe(true);
  });

  it("tokenValido recusa formatos errados", () => {
    expect(tokenValido("")).toBe(false);
    expect(tokenValido("curto")).toBe(false);
    expect(tokenValido("a".repeat(44))).toBe(false);
    expect(tokenValido(`${"a".repeat(42)}+`)).toBe(false);
  });

  it("o banco guarda sha256 do token (32 bytes), nunca o token", () => {
    const token = gerarToken();
    const h = hashToken(token);
    expect(h.length).toBe(32);
    expect(h.toString("hex")).not.toContain(token);
    expect(hashToken(token).equals(h)).toBe(true);
    expect(hashToken(gerarToken()).equals(h)).toBe(false);
  });

  it("cookie: nome, httpOnly, sameSite=lax e path=/; secure só em produção", () => {
    expect(SESSION_COOKIE.name).toBe("agendei_session");
    expect(SESSION_COOKIE.options.httpOnly).toBe(true);
    expect(SESSION_COOKIE.options.sameSite).toBe("lax");
    expect(SESSION_COOKIE.options.path).toBe("/");
    expect(SESSION_COOKIE.options.secure).toBe(process.env.NODE_ENV === "production");
    expect(SESSION_TTL_DIAS).toBe(30);
  });
});
