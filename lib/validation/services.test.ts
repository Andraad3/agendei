import { describe, expect, it } from "vitest";
import { formatCentsForInput, parsePriceToCents, serviceSchema } from "@/lib/validation/services";

describe("parsePriceToCents", () => {
  it.each([
    ["50", 5000],
    ["50,00", 5000],
    ["50,5", 5050],
    ["45,90", 4590],
    ["1.250,90", 125090],
    ["R$ 35", 3500],
    ["R$35,00", 3500],
    ["0", 0],
    ["12.5", 1250],
  ])("converte %s em %i centavos", (input, cents) => {
    expect(parsePriceToCents(input)).toBe(cents);
  });

  it.each(["", "abc", "10,123", "-5", "1.2.3", "R$"])("recusa %s", (input) => {
    expect(parsePriceToCents(input)).toBeNull();
  });

  it("é o inverso de formatCentsForInput", () => {
    expect(formatCentsForInput(4590)).toBe("45,90");
    expect(parsePriceToCents(formatCentsForInput(4590))).toBe(4590);
  });
});

describe("serviceSchema", () => {
  const valid = { name: "Corte", durationMinutes: "30", price: "45,00", active: true };

  it("converte duração e preço", () => {
    expect(serviceSchema.parse(valid)).toEqual({
      name: "Corte",
      durationMinutes: 30,
      priceCents: 4500,
      active: true,
    });
  });

  it("recusa duração fora do intervalo", () => {
    expect(serviceSchema.safeParse({ ...valid, durationMinutes: "4" }).success).toBe(false);
    expect(serviceSchema.safeParse({ ...valid, durationMinutes: "601" }).success).toBe(false);
    expect(serviceSchema.safeParse({ ...valid, durationMinutes: "30.5" }).success).toBe(false);
  });

  it("recusa preço inválido", () => {
    const result = serviceSchema.safeParse({ ...valid, price: "grátis" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["price"]);
  });

  it("aceita preço zero", () => {
    expect(serviceSchema.safeParse({ ...valid, price: "0" }).success).toBe(true);
  });

  it("exige o nome", () => {
    expect(serviceSchema.safeParse({ ...valid, name: "" }).success).toBe(false);
  });
});
