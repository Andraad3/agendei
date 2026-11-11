import { describe, expect, it } from "vitest";
import { pgCode, pgHint } from "./client";

describe("erros do Postgres (pgHint / pgCode)", () => {
  it("devolve o hint estável da função", () => {
    expect(pgHint({ hint: "slot_taken", message: "x" })).toBe("slot_taken");
    expect(pgHint({ hint: "email_taken" })).toBe("email_taken");
  });

  it("violação da constraint de sobreposição (23P01) vira slot_taken", () => {
    expect(pgHint({ code: "23P01" })).toBe("slot_taken");
  });

  it("sem hint devolve null; hint vazio também", () => {
    expect(pgHint({ code: "42501" })).toBeNull();
    expect(pgHint({ hint: "" })).toBeNull();
    expect(pgHint(new Error("boom"))).toBeNull();
    expect(pgHint(null)).toBeNull();
    expect(pgHint("texto")).toBeNull();
  });

  it("pgCode devolve o SQLSTATE, ou null", () => {
    expect(pgCode({ code: "42501" })).toBe("42501");
    expect(pgCode({ hint: "x" })).toBeNull();
    expect(pgCode(undefined)).toBeNull();
  });
});
