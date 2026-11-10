import { z } from "zod";
import { HH_MM_REGEX, timeToMinutes } from "./common";

/** Uma faixa de atendimento em um dia da semana, em hora local do negócio. */
export const workingHourRangeSchema = z.object({
  weekday: z.number().int().min(0, "Dia inválido").max(6, "Dia inválido"),
  start: z.string().regex(HH_MM_REGEX, "Use o formato HH:MM"),
  end: z.string().regex(HH_MM_REGEX, "Use o formato HH:MM"),
});

export type WorkingHourRange = z.output<typeof workingHourRangeSchema>;

const WEEKDAY_NAMES = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/**
 * Lista completa de faixas de um profissional. Valida `início < fim` em cada faixa e
 * que as faixas de um mesmo dia não se sobrepõem. Devolve as faixas ordenadas.
 */
export const workingHoursSchema = z
  .array(workingHourRangeSchema)
  .max(70, "Muitas faixas de horário")
  .superRefine((ranges, ctx) => {
    ranges.forEach((range, index) => {
      if (timeToMinutes(range.start) >= timeToMinutes(range.end)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "end"],
          message: `${WEEKDAY_NAMES[range.weekday]}: o fim precisa ser depois do início`,
        });
      }
    });

    const byDay = new Map<number, { range: WorkingHourRange; index: number }[]>();
    ranges.forEach((range, index) => {
      const list = byDay.get(range.weekday) ?? [];
      list.push({ range, index });
      byDay.set(range.weekday, list);
    });

    for (const [weekday, list] of byDay) {
      const sorted = [...list].sort(
        (a, b) => timeToMinutes(a.range.start) - timeToMinutes(b.range.start),
      );
      for (let i = 1; i < sorted.length; i++) {
        const previous = sorted[i - 1];
        const current = sorted[i];
        if (timeToMinutes(current.range.start) < timeToMinutes(previous.range.end)) {
          ctx.addIssue({
            code: "custom",
            path: [current.index, "start"],
            message: `${WEEKDAY_NAMES[weekday]}: faixas de horário não podem se sobrepor`,
          });
        }
      }
    }
  })
  .transform((ranges) =>
    [...ranges].sort(
      (a, b) =>
        a.weekday - b.weekday || timeToMinutes(a.start) - timeToMinutes(b.start),
    ),
  );

/**
 * O formulário envia as faixas como JSON num campo oculto (`hours`).
 * Este schema faz o parse do JSON e valida a lista.
 */
export const workingHoursFormSchema = z
  .string()
  .transform((text, ctx) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      ctx.addIssue({ code: "custom", message: "Horários em formato inválido" });
      return z.NEVER;
    }
  })
  .pipe(workingHoursSchema);
