import { describe, expect, it } from "vitest";
import { estaNaPrevisao, situacaoDaReceita, taxaDeConversao, ticketMedio, variacao } from "./metricas";

const AGORA = new Date("2026-11-17T12:00:00.000Z");
const PASSADO = new Date("2026-11-17T11:00:00.000Z");
const FUTURO = new Date("2026-11-17T13:00:00.000Z");

describe("situacaoDaReceita", () => {
  it("concluída é realizada, mesmo com o fim no futuro", () => {
    expect(situacaoDaReceita("completed", FUTURO, AGORA)).toBe("realizada");
  });

  it("confirmada com fim no passado é realizada", () => {
    expect(situacaoDaReceita("confirmed", PASSADO, AGORA)).toBe("realizada");
  });

  it("confirmada com fim exatamente agora já conta como realizada", () => {
    expect(situacaoDaReceita("confirmed", AGORA, AGORA)).toBe("realizada");
  });

  it("confirmada que ainda não terminou não entra na receita do período (vai para a previsão)", () => {
    expect(situacaoDaReceita("confirmed", FUTURO, AGORA)).toBeNull();
  });

  it("cancelada e falta são perdidas", () => {
    expect(situacaoDaReceita("cancelled", PASSADO, AGORA)).toBe("perdida");
    expect(situacaoDaReceita("no_show", PASSADO, AGORA)).toBe("perdida");
  });

  it("status desconhecido não entra em receita nenhuma", () => {
    expect(situacaoDaReceita("arquivada", PASSADO, AGORA)).toBeNull();
  });
});

describe("taxaDeConversao", () => {
  it("reservas ÷ visitantes", () => {
    expect(taxaDeConversao(5, 100)).toBe(0.05);
  });

  it("sem visitantes, zero (sem divisão por zero)", () => {
    expect(taxaDeConversao(0, 0)).toBe(0);
    expect(taxaDeConversao(3, 0)).toBe(0);
  });
});

describe("ticketMedio", () => {
  it("receita realizada ÷ reservas realizadas, em centavos", () => {
    expect(ticketMedio(12000, 3)).toBe(4000);
  });

  it("arredonda os centavos (10001 ÷ 3 = 3333,67 → 3334)", () => {
    expect(ticketMedio(10001, 3)).toBe(3334);
  });

  it("sem reservas realizadas, zero", () => {
    expect(ticketMedio(0, 0)).toBe(0);
    expect(ticketMedio(5000, 0)).toBe(0);
  });
});

describe("variacao", () => {
  it("alta arredondada para inteiro", () => {
    expect(variacao(112, 100)).toEqual({ percentual: 12, direcao: "alta" });
  });

  it("baixa com sinal negativo", () => {
    expect(variacao(9, 10)).toEqual({ percentual: -10, direcao: "baixa" });
  });

  it("anterior zero não tem base (—), mesmo quando o atual é positivo", () => {
    expect(variacao(5, 0)).toEqual({ percentual: null, direcao: "sem-base" });
    expect(variacao(0, 0)).toEqual({ percentual: null, direcao: "sem-base" });
  });

  it("a direção segue o número arredondado: +0,1% vira 0% estável, sem sinal", () => {
    expect(variacao(1001, 1000)).toEqual({ percentual: 0, direcao: "estavel" });
  });

  it("queda para zero é -100%", () => {
    expect(variacao(0, 40)).toEqual({ percentual: -100, direcao: "baixa" });
  });
});

describe("estaNaPrevisao (confirmadas dos próximos N dias)", () => {
  const LIMITE = new Date("2026-12-17T12:00:00.000Z");

  it("confirmada que começa depois de agora e até o limite entra", () => {
    expect(estaNaPrevisao("confirmed", new Date("2026-11-18T10:00:00.000Z"), AGORA, LIMITE)).toBe(true);
  });

  it("começa exatamente no limite ainda entra; depois do limite, não", () => {
    expect(estaNaPrevisao("confirmed", LIMITE, AGORA, LIMITE)).toBe(true);
    expect(estaNaPrevisao("confirmed", new Date(LIMITE.getTime() + 1), AGORA, LIMITE)).toBe(false);
  });

  it("já começou (inclusive exatamente agora) não entra", () => {
    expect(estaNaPrevisao("confirmed", PASSADO, AGORA, LIMITE)).toBe(false);
    expect(estaNaPrevisao("confirmed", AGORA, AGORA, LIMITE)).toBe(false);
  });

  it("só confirmadas: cancelada, concluída e falta ficam de fora", () => {
    for (const status of ["cancelled", "completed", "no_show"]) {
      expect(estaNaPrevisao(status, FUTURO, AGORA, LIMITE)).toBe(false);
    }
  });
});
