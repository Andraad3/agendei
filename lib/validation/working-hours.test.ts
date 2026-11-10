import { describe, expect, it } from "vitest";
import { workingHoursFormSchema, workingHoursSchema } from "@/lib/validation/working-hours";

describe("workingHoursSchema", () => {
  it("aceita faixas que não se sobrepõem e devolve ordenadas", () => {
    const parsed = workingHoursSchema.parse([
      { weekday: 2, start: "13:00", end: "18:00" },
      { weekday: 1, start: "09:00", end: "12:00" },
      { weekday: 2, start: "09:00", end: "12:00" },
    ]);
    expect(parsed.map((r) => `${r.weekday} ${r.start}`)).toEqual([
      "1 09:00",
      "2 09:00",
      "2 13:00",
    ]);
  });

  it("aceita faixas encostadas (fim de uma igual ao início da outra)", () => {
    expect(
      workingHoursSchema.safeParse([
        { weekday: 1, start: "09:00", end: "12:00" },
        { weekday: 1, start: "12:00", end: "13:00" },
      ]).success,
    ).toBe(true);
  });

  it("recusa início igual ou posterior ao fim", () => {
    expect(
      workingHoursSchema.safeParse([{ weekday: 1, start: "12:00", end: "12:00" }]).success,
    ).toBe(false);
    expect(
      workingHoursSchema.safeParse([{ weekday: 1, start: "18:00", end: "09:00" }]).success,
    ).toBe(false);
  });

  it("recusa faixas sobrepostas no mesmo dia, apontando a faixa que conflita", () => {
    const result = workingHoursSchema.safeParse([
      { weekday: 3, start: "09:00", end: "12:00" },
      { weekday: 3, start: "11:30", end: "14:00" },
    ]);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([1, "start"]);
  });

  it("aceita sobreposição entre dias diferentes", () => {
    expect(
      workingHoursSchema.safeParse([
        { weekday: 3, start: "09:00", end: "12:00" },
        { weekday: 4, start: "09:00", end: "12:00" },
      ]).success,
    ).toBe(true);
  });

  it("recusa dia da semana e horário fora do padrão", () => {
    expect(workingHoursSchema.safeParse([{ weekday: 7, start: "09:00", end: "10:00" }]).success).toBe(false);
    expect(workingHoursSchema.safeParse([{ weekday: 1, start: "9:00", end: "10:00" }]).success).toBe(false);
    expect(workingHoursSchema.safeParse([{ weekday: 1, start: "24:00", end: "25:00" }]).success).toBe(false);
  });

  it("aceita lista vazia (profissional sem expediente)", () => {
    expect(workingHoursSchema.parse([])).toEqual([]);
  });
});

describe("workingHoursFormSchema", () => {
  it("lê o JSON enviado pelo formulário", () => {
    const parsed = workingHoursFormSchema.parse(
      JSON.stringify([{ weekday: 1, start: "09:00", end: "18:00" }]),
    );
    expect(parsed).toEqual([{ weekday: 1, start: "09:00", end: "18:00" }]);
  });

  it("recusa JSON quebrado", () => {
    expect(workingHoursFormSchema.safeParse("[{").success).toBe(false);
  });
});
