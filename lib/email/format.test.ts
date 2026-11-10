import { describe, expect, it } from "vitest";
import { formatBookingWhen, localDateKey } from "./format";

const SP = "America/Sao_Paulo";

describe("formatBookingWhen", () => {
  it("mostra a hora no fuso do negócio, não em UTC", () => {
    // 2035-07-02 10:00 em São Paulo (UTC-3) = 13:00 UTC
    const text = formatBookingWhen(new Date("2035-07-02T13:00:00Z"), SP);
    expect(text).toContain("10:00");
    expect(text).toContain("02");
    expect(text).toContain("julho");
    expect(text).toContain(" às 10:00");
  });

  it("usa o dia local quando a hora UTC já virou o dia", () => {
    // 2035-07-02 22:30 UTC = 2035-07-02 19:30 em São Paulo (mesmo dia)
    // 2035-07-03 01:00 UTC = 2035-07-02 22:00 em São Paulo (dia anterior no fuso do negócio)
    expect(formatBookingWhen(new Date("2035-07-03T01:00:00Z"), SP)).toContain("02 de julho");
  });
});

describe("localDateKey", () => {
  it("devolve a data local do fuso", () => {
    expect(localDateKey(new Date("2035-07-03T01:00:00Z"), SP)).toBe("2035-07-02");
    expect(localDateKey(new Date("2035-07-03T01:00:00Z"), "UTC")).toBe("2035-07-03");
  });
});
