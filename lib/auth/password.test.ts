import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("hashPassword / verifyPassword (argon2id)", () => {
  it("gera hash argon2id no formato PHC, sem a senha em claro", async () => {
    const h = await hashPassword("senha-forte-123");
    expect(h.startsWith("$argon2id$v=19$")).toBe(true);
    expect(h).not.toContain("senha-forte-123");
  });

  it("o mesmo texto gera hashes diferentes (sal aleatório) e ambos conferem", async () => {
    const a = await hashPassword("mesma-senha");
    const b = await hashPassword("mesma-senha");
    expect(a).not.toBe(b);
    expect(await verifyPassword("mesma-senha", a)).toBe(true);
    expect(await verifyPassword("mesma-senha", b)).toBe(true);
  });

  it("senha errada, quase igual, ou vazia não confere", async () => {
    const h = await hashPassword("senha-forte-123");
    expect(await verifyPassword("senha-forte-124", h)).toBe(false);
    expect(await verifyPassword("Senha-forte-123", h)).toBe(false);
    expect(await verifyPassword("", h)).toBe(false);
  });

  it("hash malformado ou de outro formato devolve false, sem lançar", async () => {
    expect(await verifyPassword("qualquer", "")).toBe(false);
    expect(await verifyPassword("qualquer", "não-é-hash")).toBe(false);
    expect(await verifyPassword("qualquer", "$2b$10$abcdefghijklmnopqrstuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuu")).toBe(false);
  });
});
