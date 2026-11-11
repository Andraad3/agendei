import { describe, expect, it } from "vitest";
import { getAvatarIdentity } from "./avatar";

describe("getAvatarIdentity", () => {
  it("normaliza espaços e preserva iniciais acentuadas", () => {
    expect(getAvatarIdentity("  Érica   Ávila ").initials).toBe("ÉÁ");
  });

  it("deriva uma cor estável do nome normalizado", () => {
    expect(getAvatarIdentity("Ana  Souza")).toEqual(getAvatarIdentity(" Ana Souza "));
  });

  it("usa fallback para nome vazio", () => {
    expect(getAvatarIdentity("   ").initials).toBe("?");
  });
});
