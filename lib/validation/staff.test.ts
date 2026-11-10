import { describe, expect, it } from "vitest";
import { staffSchema } from "@/lib/validation/staff";

const SERVICE_ID = "3f6c1a5e-8d2b-4c7a-9e1f-0a1b2c3d4e5f";

describe("staffSchema", () => {
  it("aceita profissional sem e-mail e normaliza o e-mail vazio para null", () => {
    const parsed = staffSchema.parse({
      name: "Ana",
      email: "  ",
      active: true,
      serviceIds: [SERVICE_ID],
    });
    expect(parsed.email).toBeNull();
    expect(parsed.serviceIds).toEqual([SERVICE_ID]);
  });

  it("aceita e-mail válido", () => {
    expect(
      staffSchema.parse({ name: "Ana", email: "ana@exemplo.com", active: true, serviceIds: [] }).email,
    ).toBe("ana@exemplo.com");
  });

  it("recusa e-mail malformado", () => {
    expect(
      staffSchema.safeParse({ name: "Ana", email: "ana@", active: true, serviceIds: [] }).success,
    ).toBe(false);
  });

  it("recusa serviço que não é um uuid", () => {
    expect(
      staffSchema.safeParse({ name: "Ana", email: "", active: true, serviceIds: ["abc"] }).success,
    ).toBe(false);
  });

  it("exige o nome", () => {
    expect(staffSchema.safeParse({ name: "A", email: "", active: true, serviceIds: [] }).success).toBe(false);
  });
});
