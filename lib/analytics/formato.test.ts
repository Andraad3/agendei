import { describe, expect, it } from "vitest";
import { formatarFracao, formatarInteiro, formatarReais, textoDaVariacao } from "./formato";
import { variacao } from "./metricas";

describe("formatarReais (pt-BR)", () => {
  it("centavos viram R$ com separador de milhar e vírgula", () => {
    expect(formatarReais(123400)).toBe("R$ 1.234,00");
  });

  it("mantém os centavos", () => {
    expect(formatarReais(4050)).toBe("R$ 40,50");
  });

  it("zero", () => {
    expect(formatarReais(0)).toBe("R$ 0,00");
  });
});

describe("formatarInteiro e formatarFracao", () => {
  it("inteiro com ponto de milhar", () => {
    expect(formatarInteiro(1234)).toBe("1.234");
  });

  it("fração vira percentual com vírgula", () => {
    expect(formatarFracao(0.05)).toBe("5%");
    expect(formatarFracao(0.1234)).toBe("12,3%");
    expect(formatarFracao(0)).toBe("0%");
  });
});

describe("textoDaVariacao", () => {
  it("alta tem sinal de mais e a referência do período", () => {
    expect(textoDaVariacao(variacao(112, 100), 30)).toBe("+12% vs. 30 dias anteriores");
  });

  it("baixa usa o sinal de menos tipográfico", () => {
    expect(textoDaVariacao(variacao(9, 10), 7)).toBe("−10% vs. 7 dias anteriores");
  });

  it("estável não tem sinal", () => {
    expect(textoDaVariacao(variacao(1001, 1000), 90)).toBe("0% vs. 90 dias anteriores");
  });

  it("sem base de comparação mostra só o travessão", () => {
    expect(textoDaVariacao(variacao(5, 0), 30)).toBe("—");
  });
});
