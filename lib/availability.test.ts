import { describe, expect, it } from "vitest";
import {
  type AvailabilityInput,
  type BusyInterval,
  computeAvailability,
  type WorkingHoursInput,
} from "@/lib/availability";
import { localWeekday } from "@/lib/time";

// Todas as datas esperadas usam offset explícito, então o resultado não depende de TZ.
const SP = "America/Sao_Paulo"; // UTC-03, sem horário de verão desde 2019
const TOKYO = "Asia/Tokyo"; // UTC+09, sem horário de verão
const NY = "America/New_York";
const LISBON = "Europe/Lisbon";

const DAY = "2026-11-11"; // quarta-feira
const PAST = new Date("2025-01-01T00:00:00Z"); // "agora" bem antes de todas as datas testadas

/** ISO UTC de um horário local com offset explícito. */
const at = (local: string, offset: string) => new Date(`${local}${offset}`).toISOString();

/** Expediente de um profissional no dia-da-semana de `date`. */
function shift(staffId: string, start: string, end: string, date = DAY): WorkingHoursInput {
  return { staffId, weekday: localWeekday(date), start, end };
}

function booking(staffId: string, start: string, end: string): BusyInterval {
  return { staffId, start: new Date(start), end: new Date(end), kind: "booking" };
}

function timeOff(staffId: string, start: string, end: string): BusyInterval {
  return { staffId, start: new Date(start), end: new Date(end), kind: "time_off" };
}

function input(over: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    date: DAY,
    timezone: SP,
    durationMinutes: 30,
    bufferMinutes: 0,
    minNoticeMinutes: 0,
    now: PAST,
    staffIds: ["ze"],
    workingHours: [shift("ze", "09:00", "12:00")],
    busy: [],
    ...over,
  };
}

const starts = (slots: { start: string }[]) => slots.map((s) => s.start);

describe("computeAvailability: dia normal", () => {
  it("lista inícios a cada 15 min dentro do expediente, com o atendimento inteiro dentro dele", () => {
    const slots = computeAvailability(input());
    // 09:00 até 11:30 (11:30 + 30 min termina exatamente às 12:00)
    expect(slots).toHaveLength(11);
    expect(slots[0]).toEqual({
      start: at("2026-11-11T09:00", "-03:00"),
      end: at("2026-11-11T09:30", "-03:00"),
      staffIds: ["ze"],
    });
    expect(slots.at(-1)?.start).toBe(at("2026-11-11T11:30", "-03:00"));
    expect(slots.at(-1)?.end).toBe(at("2026-11-11T12:00", "-03:00"));
  });

  it("ordena por início e não repete instantes", () => {
    const slots = computeAvailability(input({ staffIds: ["ze", "ze"] }));
    const s = starts(slots);
    expect(new Set(s).size).toBe(s.length);
    expect([...s].sort()).toEqual(s);
  });

  it("conta os inícios a partir do início do expediente (não de um múltiplo fixo)", () => {
    const slots = computeAvailability(
      input({ workingHours: [shift("ze", "09:10", "10:00")], durationMinutes: 20 }),
    );
    expect(starts(slots)).toEqual([
      at("2026-11-11T09:10", "-03:00"),
      at("2026-11-11T09:25", "-03:00"),
      at("2026-11-11T09:40", "-03:00"),
    ]);
  });

  it("não produz slot em dia sem expediente para o weekday", () => {
    const slots = computeAvailability(input({ workingHours: [shift("ze", "09:00", "12:00", "2026-11-12")] }));
    expect(slots).toEqual([]);
  });
});

describe("computeAvailability: intervalo (buffer) entre reservas", () => {
  it("expande a reserva em bufferMinutes para os dois lados", () => {
    // Reserva 10:00–10:30, buffer 10 min. Atendimento de 30 min + buffer dos dois lados não
    // pode tocar a reserva: bloqueados 09:30, 09:45, 10:00, 10:15 e 10:30. Livres: 09:15 e 10:45
    // (inícios são de 15 em 15 a partir de 09:00, então 10:40 nem é candidato).
    const slots = computeAvailability(
      input({
        bufferMinutes: 10,
        workingHours: [shift("ze", "09:00", "12:00")],
        busy: [booking("ze", at("2026-11-11T10:00", "-03:00"), at("2026-11-11T10:30", "-03:00"))],
      }),
    );
    const s = starts(slots);
    expect(s).toContain(at("2026-11-11T09:15", "-03:00"));
    expect(s).toContain(at("2026-11-11T10:45", "-03:00"));
    for (const hm of ["09:30", "09:45", "10:00", "10:15", "10:30"]) {
      expect(s).not.toContain(at(`2026-11-11T${hm}`, "-03:00"));
    }
  });

  it("sem buffer, só bloqueia sobreposição real (encostar não conflita)", () => {
    const slots = computeAvailability(
      input({
        bufferMinutes: 0,
        busy: [booking("ze", at("2026-11-11T10:00", "-03:00"), at("2026-11-11T10:30", "-03:00"))],
      }),
    );
    const s = starts(slots);
    expect(s).toContain(at("2026-11-11T09:30", "-03:00")); // termina às 10:00, encosta
    expect(s).toContain(at("2026-11-11T10:30", "-03:00")); // começa às 10:30, encosta
    expect(s).not.toContain(at("2026-11-11T10:15", "-03:00"));
  });
});

describe("computeAvailability: antecedência mínima", () => {
  it("não oferece horário antes de now + minNoticeMinutes, e inclui o limite exato", () => {
    const slots = computeAvailability(
      input({
        now: new Date(at("2026-11-11T10:00", "-03:00")),
        minNoticeMinutes: 60,
        workingHours: [shift("ze", "09:00", "12:00")],
      }),
    );
    // Limite: 11:00. Início 11:00, 11:15 e 11:30 (termina às 12:00).
    expect(starts(slots)).toEqual([
      at("2026-11-11T11:00", "-03:00"),
      at("2026-11-11T11:15", "-03:00"),
      at("2026-11-11T11:30", "-03:00"),
    ]);
  });

  it("descarta tudo quando o dia já passou", () => {
    const slots = computeAvailability(
      input({ now: new Date(at("2026-11-11T13:00", "-03:00")), minNoticeMinutes: 0 }),
    );
    expect(slots).toEqual([]);
  });
});

describe("computeAvailability: serviço mais longo que a janela", () => {
  it("nenhum slot quando a duração não cabe no expediente", () => {
    const slots = computeAvailability(
      input({ durationMinutes: 90, workingHours: [shift("ze", "09:00", "10:00")] }),
    );
    expect(slots).toEqual([]);
  });

  it("cabe exatamente quando a duração é igual ao expediente", () => {
    const slots = computeAvailability(
      input({ durationMinutes: 60, workingHours: [shift("ze", "09:00", "10:00")] }),
    );
    expect(starts(slots)).toEqual([at("2026-11-11T09:00", "-03:00")]);
  });

  it("nenhum slot quando a janela livre (depois de uma reserva) é menor que o serviço", () => {
    const slots = computeAvailability(
      input({
        durationMinutes: 60,
        workingHours: [shift("ze", "09:00", "11:00")],
        // Livre só 10:30–11:00 (30 min): nenhum atendimento de 60 min cabe.
        busy: [booking("ze", at("2026-11-11T09:30", "-03:00"), at("2026-11-11T10:30", "-03:00"))],
      }),
    );
    expect(slots).toEqual([]);
  });
});

describe("computeAvailability: expediente partido", () => {
  const split = [shift("ze", "09:00", "12:00"), shift("ze", "13:00", "18:00")];

  it("oferece slots nos dois blocos e nenhum que atravesse o almoço", () => {
    const slots = computeAvailability(
      input({ durationMinutes: 60, workingHours: split }),
    );
    const s = starts(slots);
    expect(s).toContain(at("2026-11-11T11:00", "-03:00")); // termina 12:00, cabe
    expect(s).toContain(at("2026-11-11T13:00", "-03:00"));
    expect(s).not.toContain(at("2026-11-11T11:30", "-03:00")); // atravessaria o almoço
    expect(s).not.toContain(at("2026-11-11T12:00", "-03:00")); // almoço
    expect(s).not.toContain(at("2026-11-11T12:30", "-03:00"));
    expect(s).toContain(at("2026-11-11T17:00", "-03:00")); // termina 18:00
    expect(s).not.toContain(at("2026-11-11T17:15", "-03:00"));
  });
});

describe("computeAvailability: time_off parcial", () => {
  it("bloqueia só o período do bloqueio, sem buffer", () => {
    // Folga 12:00–14:00. Atendimento 30 min, buffer 10 (não se aplica a time_off).
    const slots = computeAvailability(
      input({
        bufferMinutes: 10,
        workingHours: [shift("ze", "09:00", "18:00")],
        busy: [timeOff("ze", at("2026-11-11T12:00", "-03:00"), at("2026-11-11T14:00", "-03:00"))],
      }),
    );
    const s = starts(slots);
    expect(s).toContain(at("2026-11-11T11:30", "-03:00")); // termina às 12:00, encosta
    expect(s).not.toContain(at("2026-11-11T11:45", "-03:00"));
    expect(s).not.toContain(at("2026-11-11T13:45", "-03:00"));
    expect(s).toContain(at("2026-11-11T14:00", "-03:00"));
  });
});

describe("computeAvailability: qualquer profissional", () => {
  const ana = "ana";
  const bruno = "bruno";
  const busy = [
    timeOff(bruno, at("2026-11-11T09:00", "-03:00"), at("2026-11-11T10:30", "-03:00")),
    booking(ana, at("2026-11-11T10:00", "-03:00"), at("2026-11-11T11:00", "-03:00")),
  ];
  const workingHours = [shift(ana, "09:00", "12:00"), shift(bruno, "09:00", "12:00")];

  it("une os slots e lista quem está livre em cada instante", () => {
    const slots = computeAvailability(input({ staffIds: [ana, bruno], workingHours, busy }));
    const byStart = new Map(slots.map((s) => [s.start, s.staffIds]));

    // Bruno de folga até 10:30; Ana ocupada 10:00–11:00.
    expect(byStart.get(at("2026-11-11T09:00", "-03:00"))).toEqual([ana]);
    expect(byStart.get(at("2026-11-11T10:30", "-03:00"))).toEqual([bruno]);
    expect(byStart.get(at("2026-11-11T11:00", "-03:00"))).toEqual([ana, bruno]);
  });

  it("um slot por instante, mesmo que vários profissionais estejam livres", () => {
    const slots = computeAvailability(input({ staffIds: [ana, bruno], workingHours, busy }));
    const s = starts(slots);
    expect(new Set(s).size).toBe(s.length);
  });

  it("respeita a ordem de input.staffIds em staffIds", () => {
    const slots = computeAvailability(input({ staffIds: [bruno, ana], workingHours, busy }));
    const at1100 = slots.find((s) => s.start === at("2026-11-11T11:00", "-03:00"));
    expect(at1100?.staffIds).toEqual([bruno, ana]);
  });

  it("ignora reservas e bloqueios de quem não está em staffIds", () => {
    const slots = computeAvailability(
      input({ staffIds: [ana], workingHours, busy: [...busy] }),
    );
    expect(slots.every((s) => s.staffIds.every((id) => id === ana))).toBe(true);
    // Sem Bruno na lista, o horário das 09:00 continua livre para Ana.
    expect(starts(slots)).toContain(at("2026-11-11T09:00", "-03:00"));
  });
});

describe("computeAvailability: virada de dia", () => {
  it("São Paulo às 22:00 local cai no dia seguinte em UTC", () => {
    const slots = computeAvailability(
      input({
        date: "2026-11-10",
        timezone: SP,
        durationMinutes: 60,
        stepMinutes: 30,
        workingHours: [shift("ze", "20:00", "23:00", "2026-11-10")],
      }),
    );
    // Local 20:00–22:00 (último início que termina às 23:00). 21:00 local já é 00:00 UTC do dia 11.
    expect(starts(slots)).toEqual([
      at("2026-11-10T20:00", "-03:00"),
      at("2026-11-10T20:30", "-03:00"),
      at("2026-11-10T21:00", "-03:00"),
      at("2026-11-10T21:30", "-03:00"),
      at("2026-11-10T22:00", "-03:00"),
    ]);
    expect(starts(slots)[2]).toBe("2026-11-11T00:00:00.000Z");
    // 22:00 local de 10/11 = 01:00 UTC de 11/11
    expect(slots.at(-1)?.start).toBe("2026-11-11T01:00:00.000Z");
  });

  it("Tóquio das 08:00 local do dia 11 ainda é dia 10 em UTC", () => {
    const slots = computeAvailability(
      input({
        date: DAY,
        timezone: TOKYO,
        durationMinutes: 30,
        workingHours: [shift("ze", "08:00", "09:00")],
      }),
    );
    expect(slots[0]?.start).toBe("2026-11-10T23:00:00.000Z");
    expect(slots.at(-1)?.start).toBe("2026-11-10T23:30:00.000Z");
  });
});

describe("computeAvailability: horário de verão", () => {
  it("New York, início do DST (2026-03-08): 09:00 local é 13:00 UTC, e não 14:00", () => {
    const slots = computeAvailability(
      input({
        date: "2026-03-08",
        timezone: NY,
        durationMinutes: 60,
        stepMinutes: 60,
        workingHours: [shift("ze", "09:00", "12:00", "2026-03-08")],
      }),
    );
    expect(starts(slots)).toEqual([
      "2026-03-08T13:00:00.000Z",
      "2026-03-08T14:00:00.000Z",
      "2026-03-08T15:00:00.000Z",
    ]);
  });

  it("New York, dia anterior ao DST: 09:00 local é 14:00 UTC", () => {
    const slots = computeAvailability(
      input({
        date: "2026-03-07",
        timezone: NY,
        durationMinutes: 60,
        stepMinutes: 60,
        workingHours: [shift("ze", "09:00", "10:00", "2026-03-07")],
      }),
    );
    expect(starts(slots)).toEqual(["2026-03-07T14:00:00.000Z"]);
  });

  it("New York, fim do DST (2026-11-01): 09:00 já é EST, 14:00 UTC; 18:00 EST é 23:00 UTC", () => {
    const slots = computeAvailability(
      input({
        date: "2026-11-01",
        timezone: NY,
        durationMinutes: 60,
        stepMinutes: 60,
        workingHours: [shift("ze", "09:00", "18:00", "2026-11-01")],
      }),
    );
    // A transição é às 02:00 locais, então às 09:00 o offset já é -05:00.
    expect(slots[0]?.start).toBe("2026-11-01T14:00:00.000Z");
    // Último início com 60 min cabendo até 18:00 EST (23:00 UTC): 17:00 EST = 22:00 UTC.
    expect(slots.at(-1)?.start).toBe("2026-11-01T22:00:00.000Z");
    expect(slots.at(-1)?.end).toBe("2026-11-01T23:00:00.000Z");
  });

  it("New York, fim do DST: horário ambíguo (01:30) usa a primeira ocorrência (EDT)", () => {
    // Expediente 00:00–01:30. Ambíguo: 01:30 EDT = 05:30 UTC (primeira ocorrência).
    const slots = computeAvailability(
      input({
        date: "2026-11-01",
        timezone: NY,
        durationMinutes: 30,
        stepMinutes: 30,
        workingHours: [shift("ze", "00:00", "01:30", "2026-11-01")],
      }),
    );
    expect(starts(slots)).toEqual([
      "2026-11-01T04:00:00.000Z",
      "2026-11-01T04:30:00.000Z",
      "2026-11-01T05:00:00.000Z",
    ]);
    expect(slots.at(-1)?.end).toBe("2026-11-01T05:30:00.000Z");
  });

  it("New York, início do DST: horário inexistente (02:00) é empurrado para 03:00 EDT", () => {
    // Expediente 02:00–04:00 local em 2026-03-08. 02:00 não existe: vira 03:00 EDT = 07:00 UTC.
    const slots = computeAvailability(
      input({
        date: "2026-03-08",
        timezone: NY,
        durationMinutes: 60,
        stepMinutes: 60,
        workingHours: [shift("ze", "02:00", "04:00", "2026-03-08")],
      }),
    );
    expect(starts(slots)).toEqual(["2026-03-08T07:00:00.000Z"]);
  });

  it("Lisboa, início do DST (2026-03-29): 09:00 é 08:00 UTC (WEST)", () => {
    const slots = computeAvailability(
      input({
        date: "2026-03-29",
        timezone: LISBON,
        durationMinutes: 60,
        stepMinutes: 60,
        workingHours: [shift("ze", "09:00", "11:00", "2026-03-29")],
      }),
    );
    expect(starts(slots)).toEqual(["2026-03-29T08:00:00.000Z", "2026-03-29T09:00:00.000Z"]);
  });

  it("Lisboa, fim do DST (2026-10-25): 09:00 é 09:00 UTC (WET)", () => {
    const slots = computeAvailability(
      input({
        date: "2026-10-25",
        timezone: LISBON,
        durationMinutes: 60,
        stepMinutes: 60,
        workingHours: [shift("ze", "09:00", "11:00", "2026-10-25")],
      }),
    );
    expect(starts(slots)).toEqual(["2026-10-25T09:00:00.000Z", "2026-10-25T10:00:00.000Z"]);
  });
});

describe("computeAvailability: validação", () => {
  it("rejeita duração, passo e buffer inválidos", () => {
    expect(() => computeAvailability(input({ durationMinutes: 0 }))).toThrow(RangeError);
    expect(() => computeAvailability(input({ stepMinutes: 0 }))).toThrow(RangeError);
    expect(() => computeAvailability(input({ bufferMinutes: -1 }))).toThrow(RangeError);
  });

  it("rejeita data inválida", () => {
    expect(() => computeAvailability(input({ date: "2026-02-30" }))).toThrow(RangeError);
  });
});
