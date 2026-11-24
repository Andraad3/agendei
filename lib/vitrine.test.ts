import { describe, expect, it } from "vitest";
import { AA_TEXTO, contraste } from "@/lib/tema/contraste";
import type { BusyInterval, WorkingHoursInput } from "@/lib/availability";
import {
  horaCurta,
  letrasDoCartaz,
  ordenarPorRelevancia,
  proximoHorarioLivre,
  statusDoNegocio,
  type Expediente,
} from "./vitrine";

const SP = "America/Sao_Paulo";
const semana = (start: string, end: string, dias = [1, 2, 3, 4, 5, 6]): Expediente[] =>
  dias.map((weekday) => ({ weekday, start, end }));

describe("statusDoNegocio", () => {
  // 2026-11-23 é segunda-feira; São Paulo está em UTC-3.
  it("aberto mostra o fim do expediente", () => {
    expect(statusDoNegocio(new Date("2026-11-23T15:00:00Z"), SP, semana("09:00", "20:00"))).toEqual({ aberto: true, rotulo: "Aberto até 20h" });
  });

  it("antes de abrir mostra a hora de hoje", () => {
    expect(statusDoNegocio(new Date("2026-11-23T10:00:00Z"), SP, semana("09:00", "20:00"))).toEqual({ aberto: false, rotulo: "Fechado, abre às 9h" });
  });

  it("depois de fechar aponta para amanhã", () => {
    expect(statusDoNegocio(new Date("2026-11-23T23:30:00Z"), SP, semana("09:00", "20:00"))?.rotulo).toBe("Fechado, abre amanhã às 9h");
  });

  it("usa o dia do fuso do negócio, não o de UTC", () => {
    // 01:00 UTC de terça ainda é 22:00 de segunda em São Paulo.
    expect(statusDoNegocio(new Date("2026-11-24T01:00:00Z"), SP, semana("09:00", "20:00", [2]))?.rotulo).toBe("Fechado, abre amanhã às 9h");
  });

  it("pula dias fechados e nomeia o dia", () => {
    // Sábado à noite, próximo expediente na terça.
    expect(statusDoNegocio(new Date("2026-11-28T23:30:00Z"), SP, semana("09:30", "18:00", [2]))?.rotulo).toBe("Fechado, abre terça às 9h30");
  });

  it("no intervalo de almoço de todos, abre na volta", () => {
    const faixas = [...semana("09:00", "12:00"), ...semana("13:00", "19:00")];
    expect(statusDoNegocio(new Date("2026-11-23T15:30:00Z"), SP, faixas)?.rotulo).toBe("Fechado, abre às 13h");
  });

  it("une expedientes sobrepostos de profissionais diferentes", () => {
    const faixas = [...semana("09:00", "14:00"), ...semana("12:00", "20:00")];
    expect(statusDoNegocio(new Date("2026-11-23T15:30:00Z"), SP, faixas)?.rotulo).toBe("Aberto até 20h");
  });

  it("concorda com preposição e meia-noite", () => {
    expect(statusDoNegocio(new Date("2026-11-23T03:30:00Z"), SP, [{ weekday: 1, start: "01:00", end: "05:00" }])?.rotulo).toBe("Fechado, abre à 1h");
    expect(statusDoNegocio(new Date("2026-11-23T15:00:00Z"), SP, [{ weekday: 1, start: "09:00", end: "24:00" }])?.rotulo).toBe("Aberto até meia-noite");
  });

  it("sem expediente não afirma nada", () => {
    expect(statusDoNegocio(new Date("2026-11-23T15:00:00Z"), SP, [])).toBeNull();
  });

  it("formata hora curta", () => {
    expect(horaCurta("09:00:00")).toBe("9h");
    expect(horaCurta("19:30")).toBe("19h30");
  });
});

describe("ordenarPorRelevancia", () => {
  const servicos = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

  it("mais reservados primeiro e o resto na ordem do cadastro", () => {
    expect(ordenarPorRelevancia(servicos, ["c", "b"]).map((s) => s.id)).toEqual(["c", "b", "a", "d"]);
  });

  it("sem histórico mantém o cadastro", () => {
    expect(ordenarPorRelevancia(servicos, []).map((s) => s.id)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("proximoHorarioLivre", () => {
  const horas: WorkingHoursInput[] = [1, 2].flatMap((weekday) => [
    { staffId: "ze", weekday, start: "09:00", end: "12:00" },
    { staffId: "ana", weekday, start: "09:00", end: "10:00" },
  ]);
  const base = {
    dias: ["2026-11-23", "2026-11-24"],
    timezone: SP,
    now: new Date("2026-11-23T11:00:00Z"), // 08:00 local
    bufferMinutes: 10,
    minNoticeMinutes: 60,
    servicos: [
      { id: "corte", durationMinutes: 30, staffIds: ["ze", "ana"] },
      { id: "barba", durationMinutes: 20, staffIds: ["ze"] },
    ],
    workingHours: horas,
    busy: [] as BusyInterval[],
  };

  it("respeita a antecedência e devolve o serviço mais relevante", () => {
    expect(proximoHorarioLivre(base)).toEqual({ servicoId: "corte", staffId: "ze", dia: "2026-11-23", inicio: "2026-11-23T12:00:00.000Z" });
  });

  it("não oferece horário ocupado nem colado no intervalo", () => {
    const busy: BusyInterval[] = ["ze", "ana"].map((staffId) => ({
      staffId, start: new Date("2026-11-23T12:00:00Z"), end: new Date("2026-11-23T12:30:00Z"), kind: "booking",
    }));
    // Termina 09:30 + 10 min de intervalo: o próximo início na grade de 15 min é 09:45, só com o Zé.
    expect(proximoHorarioLivre({ ...base, busy })).toMatchObject({ staffId: "ze", inicio: "2026-11-23T12:45:00.000Z" });
  });

  it("não oferece horário em bloqueio", () => {
    const busy: BusyInterval[] = ["ze", "ana"].map((staffId) => ({
      staffId, start: new Date("2026-11-23T12:00:00Z"), end: new Date("2026-11-23T15:00:00Z"), kind: "time_off",
    }));
    expect(proximoHorarioLivre({ ...base, busy })).toMatchObject({ dia: "2026-11-24", inicio: "2026-11-24T12:00:00.000Z" });
  });

  it("cai no serviço seguinte quando o mais relevante não cabe no dia", () => {
    const servicos = [{ id: "longo", durationMinutes: 600, staffIds: ["ze"] }, base.servicos[1]];
    expect(proximoHorarioLivre({ ...base, servicos })).toMatchObject({ servicoId: "barba" });
  });

  it("ignora serviço sem profissional", () => {
    const servicos = [{ id: "sem", durationMinutes: 30, staffIds: [] }, base.servicos[1]];
    expect(proximoHorarioLivre({ ...base, servicos })).toMatchObject({ servicoId: "barba" });
  });

  it("sem vaga devolve null", () => {
    expect(proximoHorarioLivre({ ...base, dias: ["2026-11-25"] })).toBeNull();
  });
});

describe("letrasDoCartaz", () => {
  it("usa a maior palavra quando o nome cabe nas linhas", () => {
    expect(letrasDoCartaz("Navalha do Odair", 3)).toBe(7);
  });

  it("nome longo divide pelas linhas", () => {
    expect(letrasDoCartaz("Clínica de Fisioterapia e Reabilitação Esportiva", 3)).toBe(16);
  });

  it("nome curto não vira uma letra gigante", () => {
    expect(letrasDoCartaz("Zé", 2)).toBe(6);
  });
});

describe("contraste sobre o banner", () => {
  // Pior caso: foto branca sob a camada de 62% de preto (.camada-banner) resulta em #616161.
  it.each(["#FFE66B", "#FFFDF2"])("%s passa AA", (cor) => {
    expect(contraste(cor, "#616161")).toBeGreaterThanOrEqual(AA_TEXTO);
  });
});
