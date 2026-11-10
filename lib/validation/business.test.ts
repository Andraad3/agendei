import { describe, expect, it } from "vitest";
import { businessSettingsSchema, onboardingSchema, slugSchema } from "@/lib/validation/business";

const base = {
  name: "Barbearia do Zé",
  slug: "barbearia-do-ze",
  timezone: "America/Sao_Paulo",
  createOwnerAsStaff: false,
  ownerName: "",
};

describe("onboardingSchema", () => {
  it("aceita um negócio válido", () => {
    expect(onboardingSchema.safeParse(base).success).toBe(true);
  });

  it("recusa slugs reservados", () => {
    const result = onboardingSchema.safeParse({ ...base, slug: "painel" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/reservado/);
  });

  it("recusa slug com maiúsculas, espaços ou hífen nas pontas", () => {
    expect(slugSchema.safeParse("Barbearia").success).toBe(false);
    expect(slugSchema.safeParse("barbearia do ze").success).toBe(false);
    expect(slugSchema.safeParse("-ze-").success).toBe(false);
    expect(slugSchema.safeParse("ab").success).toBe(false);
  });

  it("recusa fuso que não existe", () => {
    expect(onboardingSchema.safeParse({ ...base, timezone: "Mars/Olympus" }).success).toBe(false);
  });

  it("exige o nome do profissional quando o dono se cadastra como profissional", () => {
    const result = onboardingSchema.safeParse({ ...base, createOwnerAsStaff: true, ownerName: "" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["ownerName"]);
    expect(
      onboardingSchema.safeParse({ ...base, createOwnerAsStaff: true, ownerName: "Zé" }).success,
    ).toBe(true);
  });

  it("exige o nome do negócio", () => {
    expect(onboardingSchema.safeParse({ ...base, name: " " }).success).toBe(false);
  });
});

describe("businessSettingsSchema", () => {
  const settings = {
    name: "Barbearia do Zé",
    timezone: "America/Sao_Paulo",
    minNoticeMinutes: "60",
    bufferMinutes: "10",
    cancelNoticeMinutes: "120",
  };

  it("converte os números vindos do formulário", () => {
    const parsed = businessSettingsSchema.parse(settings);
    expect(parsed.minNoticeMinutes).toBe(60);
    expect(parsed.bufferMinutes).toBe(10);
    expect(parsed.cancelNoticeMinutes).toBe(120);
  });

  it("recusa valores negativos, fracionados e texto", () => {
    expect(businessSettingsSchema.safeParse({ ...settings, bufferMinutes: "-1" }).success).toBe(false);
    expect(businessSettingsSchema.safeParse({ ...settings, minNoticeMinutes: "1.5" }).success).toBe(false);
    expect(businessSettingsSchema.safeParse({ ...settings, cancelNoticeMinutes: "abc" }).success).toBe(false);
  });

  it("aceita zero em todas as antecedências", () => {
    expect(
      businessSettingsSchema.safeParse({
        ...settings,
        minNoticeMinutes: "0",
        bufferMinutes: "0",
        cancelNoticeMinutes: "0",
      }).success,
    ).toBe(true);
  });
});
