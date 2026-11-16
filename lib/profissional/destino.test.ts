import { describe, expect, it } from "vitest";
import { escolherDestino } from "./destino";

describe("escolherDestino (regra pura de redirecionamento por papel)", () => {
  it("dono de negócio vai para a agenda, mesmo que também seja profissional", () => {
    expect(escolherDestino({ dono: true, profissional: false })).toBe("/painel/agenda");
    expect(escolherDestino({ dono: true, profissional: true })).toBe("/painel/agenda");
  });

  it("só profissional vai para /profissional (nunca para o onboarding)", () => {
    expect(escolherDestino({ dono: false, profissional: true })).toBe("/profissional");
  });

  it("conta sem papel nenhum vai para o onboarding", () => {
    expect(escolherDestino({ dono: false, profissional: false })).toBe("/painel/onboarding");
  });
});
