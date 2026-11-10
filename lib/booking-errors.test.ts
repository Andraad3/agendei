import { describe, expect, it } from "vitest";
import {
  MENSAGENS_RESERVA,
  ehConflitoDeHorario,
  ehHintReserva,
  extrairHint,
  mensagemErroReserva,
} from "./booking-errors";

describe("mensagemErroReserva", () => {
  it.each(Object.keys(MENSAGENS_RESERVA))("traduz o hint %s", (hint) => {
    const mensagem = mensagemErroReserva(hint);
    expect(mensagem).toBe(MENSAGENS_RESERVA[hint as keyof typeof MENSAGENS_RESERVA]);
    expect(mensagem.length).toBeGreaterThan(10);
  });

  it("mensagem de slot_taken é a pedida pelo produto", () => {
    expect(mensagemErroReserva("slot_taken")).toBe("Esse horário acabou de ser ocupado, escolha outro.");
  });

  it("hint desconhecido cai na mensagem genérica", () => {
    expect(mensagemErroReserva("alguma_coisa")).toBe("Não foi possível concluir a reserva. Tente novamente.");
    expect(mensagemErroReserva(undefined)).toBe("Não foi possível concluir a reserva. Tente novamente.");
    expect(mensagemErroReserva(null)).toBe("Não foi possível concluir a reserva. Tente novamente.");
  });

  it("não usa propriedades herdadas do objeto como hint", () => {
    expect(ehHintReserva("toString")).toBe(false);
    expect(mensagemErroReserva("constructor")).toBe("Não foi possível concluir a reserva. Tente novamente.");
  });
});

describe("ehConflitoDeHorario", () => {
  it("só slot_taken é conflito", () => {
    expect(ehConflitoDeHorario("slot_taken")).toBe(true);
    expect(ehConflitoDeHorario("min_notice")).toBe(false);
    expect(ehConflitoDeHorario(null)).toBe(false);
  });
});

describe("extrairHint", () => {
  it("lê o hint do erro do Supabase", () => {
    expect(extrairHint({ message: "x", code: "P0001", hint: "slot_taken" })).toBe("slot_taken");
  });

  it("devolve null sem hint, com hint vazio ou com valor não-objeto", () => {
    expect(extrairHint({ message: "x" })).toBeNull();
    expect(extrairHint({ hint: "" })).toBeNull();
    expect(extrairHint("slot_taken")).toBeNull();
    expect(extrairHint(null)).toBeNull();
  });
});
