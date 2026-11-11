import { describe, expect, it } from "vitest";
import { businessProfileSchema, corDestaque, normalizarInstagram, normalizarWhatsapp } from "@/lib/validation/business-profile";

describe("perfil público do negócio", () => {
  it("normaliza WhatsApp local e internacional para dígitos com DDI", () => {
    expect(normalizarWhatsapp("(11) 99999-8888")).toBe("5511999998888");
    expect(normalizarWhatsapp("+55 11 99999-8888")).toBe("5511999998888");
    expect(businessProfileSchema.parse({ bio: "", whatsapp: "(11) 99999-8888", instagram: "", address: "", accentColor: "blue" }).whatsapp).toBe("5511999998888");
  });

  it("aceita Instagram com arroba ou URL e guarda apenas usuário", () => {
    expect(normalizarInstagram("@usuario")).toBe("usuario");
    expect(normalizarInstagram("https://www.instagram.com/usuario/ ")).toBe("usuario");
  });

  it("rejeita campos inválidos e mapeia a paleta fixa", () => {
    const base = { bio: "", whatsapp: "", instagram: "", address: "", accentColor: "blue" };
    expect(businessProfileSchema.safeParse({ ...base, bio: "x".repeat(161) }).success).toBe(false);
    expect(businessProfileSchema.safeParse({ ...base, whatsapp: "abc" }).success).toBe(false);
    expect(businessProfileSchema.safeParse({ ...base, instagram: "a/b" }).success).toBe(false);
    expect(businessProfileSchema.safeParse({ ...base, accentColor: "#fff" }).success).toBe(false);
    expect(corDestaque("teal")).toBe("#0d9488");
  });
});
