import { describe, expect, it } from "vitest";
import { cadastroSchema, emailSchema, loginSchema, SENHA_MAX, SENHA_MIN } from "./validation";

describe("validação de auth (Zod)", () => {
  it("e-mail: remove espaços e põe em minúsculas", () => {
    expect(emailSchema.parse("  Ana@Example.COM  ")).toBe("ana@example.com");
  });

  it("e-mail inválido é recusado", () => {
    for (const ruim of ["", "sem-arroba", "a@", "@b.com", "a b@c.com"]) {
      expect(emailSchema.safeParse(ruim).success, ruim).toBe(false);
    }
  });

  it("cadastro exige senha de pelo menos 8 caracteres", () => {
    expect(cadastroSchema.safeParse({ email: "a@b.com", senha: "1234567" }).success).toBe(false);
    expect(cadastroSchema.safeParse({ email: "a@b.com", senha: "12345678" }).success).toBe(true);
    expect(SENHA_MIN).toBe(8);
  });

  it("senha muito longa é recusada (limite contra hash caro de entrada gigante)", () => {
    expect(cadastroSchema.safeParse({ email: "a@b.com", senha: "x".repeat(SENHA_MAX + 1) }).success).toBe(false);
  });

  it("login aceita qualquer senha não vazia (não revela a regra de cadastro)", () => {
    expect(loginSchema.safeParse({ email: "a@b.com", senha: "1" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "a@b.com", senha: "" }).success).toBe(false);
  });
});
