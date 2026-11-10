import { describe, expect, it } from "vitest";
import { backoffSeconds } from "./backoff";

describe("backoffSeconds", () => {
  it("cresce exponencialmente a partir de 60 s (2^1 * 30)", () => {
    expect(backoffSeconds(1)).toBe(60);
    expect(backoffSeconds(2)).toBe(120);
    expect(backoffSeconds(3)).toBe(240);
    expect(backoffSeconds(4)).toBe(480);
  });

  it("respeita o teto de 1 hora", () => {
    expect(backoffSeconds(7)).toBe(3600); // 128 * 30 = 3840
    expect(backoffSeconds(10)).toBe(3600);
    expect(backoffSeconds(100)).toBe(3600);
  });

  it("com 0 tentativas, espera 30 s", () => {
    expect(backoffSeconds(0)).toBe(30);
  });

  it("rejeita valores inválidos", () => {
    expect(() => backoffSeconds(-1)).toThrow(RangeError);
    expect(() => backoffSeconds(1.5)).toThrow(RangeError);
  });
});
