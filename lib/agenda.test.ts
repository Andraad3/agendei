import { describe, expect, it } from "vitest";
import {
  addDaysToLocalDate,
  buildWeekGrid,
  groupBookingsByLocalDay,
  isLocalDate,
  localDayRange,
  localWeekRange,
  parseTstzRange,
  startOfWeekLocal,
  utcToZonedParts,
  weekdayOfLocalDate,
  zonedTimeToUtc,
  type AgendaBooking,
} from "@/lib/agenda";

const SP = "America/Sao_Paulo";
const NY = "America/New_York";

describe("isLocalDate", () => {
  it("aceita datas reais e recusa datas inexistentes", () => {
    expect(isLocalDate("2026-02-28")).toBe(true);
    expect(isLocalDate("2026-02-29")).toBe(false);
    expect(isLocalDate("2026-13-01")).toBe(false);
    expect(isLocalDate("10/11/2026")).toBe(false);
  });
});

describe("calendário local", () => {
  it("soma dias cruzando mês e ano", () => {
    expect(addDaysToLocalDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToLocalDate("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("calcula o dia da semana (0 = domingo)", () => {
    expect(weekdayOfLocalDate("2026-11-08")).toBe(0);
    expect(weekdayOfLocalDate("2026-11-10")).toBe(2);
  });

  it("acha a segunda-feira da semana, inclusive quando a data é domingo", () => {
    expect(startOfWeekLocal("2026-11-10")).toBe("2026-11-09");
    expect(startOfWeekLocal("2026-11-08")).toBe("2026-11-02");
    expect(startOfWeekLocal("2026-11-09")).toBe("2026-11-09");
  });
});

describe("zonedTimeToUtc", () => {
  it("converte hora de parede de São Paulo (UTC-3, sem horário de verão) para UTC", () => {
    expect(zonedTimeToUtc("2026-11-10", "09:30", SP).toISOString()).toBe(
      "2026-11-10T12:30:00.000Z",
    );
  });

  it("respeita o horário de verão de Nova York (EDT, UTC-4, em março de 2026)", () => {
    expect(zonedTimeToUtc("2026-03-10", "09:00", NY).toISOString()).toBe(
      "2026-03-10T13:00:00.000Z",
    );
    // 08/03/2026 já é EDT (a transição acontece às 02:00 desse dia).
    expect(zonedTimeToUtc("2026-03-08", "09:00", NY).toISOString()).toBe(
      "2026-03-08T13:00:00.000Z",
    );
    expect(zonedTimeToUtc("2026-03-07", "09:00", NY).toISOString()).toBe(
      "2026-03-07T14:00:00.000Z",
    );
  });

  it("usa a primeira ocorrência de uma hora repetida (volta do horário de verão)", () => {
    // 01/11/2026 01:30 acontece duas vezes em Nova York; a primeira é EDT (UTC-4).
    expect(zonedTimeToUtc("2026-11-01", "01:30", NY).toISOString()).toBe(
      "2026-11-01T05:30:00.000Z",
    );
  });

  it("não lança erro numa hora inexistente (pulo do horário de verão)", () => {
    expect(zonedTimeToUtc("2026-03-08", "02:30", NY).toISOString()).toBe(
      "2026-03-08T06:30:00.000Z",
    );
  });

  it("é o inverso de utcToZonedParts fora das transições", () => {
    const instant = zonedTimeToUtc("2026-07-15", "18:45", SP);
    expect(utcToZonedParts(instant, SP)).toEqual({ date: "2026-07-15", time: "18:45" });
  });
});

describe("utcToZonedParts", () => {
  it("vira a data quando a hora UTC já é do dia seguinte no fuso local", () => {
    // 02:30 UTC de 11/11 = 23:30 de 10/11 em São Paulo.
    expect(utcToZonedParts(new Date("2026-11-11T02:30:00Z"), SP)).toEqual({
      date: "2026-11-10",
      time: "23:30",
    });
  });

  it("usa 00:xx (não 24:xx) à meia-noite", () => {
    expect(utcToZonedParts(new Date("2026-11-10T03:05:00Z"), SP)).toEqual({
      date: "2026-11-10",
      time: "00:05",
    });
  });
});

describe("intervalos de dia e semana", () => {
  it("o dia local vai da meia-noite à meia-noite do fuso do negócio", () => {
    const { from, to } = localDayRange("2026-11-10", SP);
    expect(from.toISOString()).toBe("2026-11-10T03:00:00.000Z");
    expect(to.toISOString()).toBe("2026-11-11T03:00:00.000Z");
  });

  it("a semana vai de segunda 00:00 até a segunda seguinte", () => {
    const { from, to } = localWeekRange("2026-11-11", SP);
    expect(from.toISOString()).toBe("2026-11-09T03:00:00.000Z");
    expect(to.toISOString()).toBe("2026-11-16T03:00:00.000Z");
  });
});

describe("parseTstzRange", () => {
  it("lê o formato do PostgREST com aspas e colchetes mistos", () => {
    const range = parseTstzRange('["2026-11-10 12:00:00+00","2026-11-10 12:30:00+00")');
    expect(range?.start.toISOString()).toBe("2026-11-10T12:00:00.000Z");
    expect(range?.end.toISOString()).toBe("2026-11-10T12:30:00.000Z");
  });

  it("lê offsets não inteiros e frações de segundo longas", () => {
    const range = parseTstzRange(
      "[2026-11-10 09:00:00.123456-03,2026-11-10 10:00:00-03)",
    );
    expect(range?.start.toISOString()).toBe("2026-11-10T12:00:00.123Z");
    expect(range?.end.toISOString()).toBe("2026-11-10T13:00:00.000Z");
  });

  it("devolve null para texto inválido", () => {
    expect(parseTstzRange("vazio")).toBeNull();
    expect(parseTstzRange("[2026-99-99 00:00:00+00,)")).toBeNull();
  });
});

function booking(id: string, start: string, end: string): AgendaBooking {
  return {
    id,
    start,
    end,
    customerName: `Cliente ${id}`,
    customerPhone: "11999990000",
    serviceName: "Corte",
    staffName: "Zé",
    staffId: "staff-zé",
    status: "confirmed",
  };
}

describe("groupBookingsByLocalDay", () => {
  it("agrupa pelo dia local, não pelo dia UTC", () => {
    const groups = groupBookingsByLocalDay(
      [
        // 23:30 de 10/11 em São Paulo (02:30 UTC de 11/11)
        booking("a", "2026-11-11T02:30:00.000Z", "2026-11-11T03:00:00.000Z"),
        booking("b", "2026-11-10T13:00:00.000Z", "2026-11-10T13:30:00.000Z"),
      ],
      SP,
    );
    expect([...groups.keys()]).toEqual(["2026-11-10"]);
    expect(groups.get("2026-11-10")?.map((b) => b.id)).toEqual(["b", "a"]);
  });

  it("separa dias diferentes e ordena cada dia pelo início", () => {
    const groups = groupBookingsByLocalDay(
      [
        booking("c", "2026-11-12T15:00:00.000Z", "2026-11-12T15:30:00.000Z"),
        booking("d", "2026-11-11T10:00:00.000Z", "2026-11-11T10:30:00.000Z"),
        booking("e", "2026-11-11T09:00:00.000Z", "2026-11-11T09:30:00.000Z"),
      ],
      SP,
    );
    expect([...groups.keys()]).toEqual(["2026-11-11", "2026-11-12"]);
    expect(groups.get("2026-11-11")?.map((b) => b.id)).toEqual(["e", "d"]);
  });

  it("devolve mapa vazio sem reservas", () => {
    expect(groupBookingsByLocalDay([], SP).size).toBe(0);
  });
});

describe("buildWeekGrid", () => {
  it("monta 7 dias de segunda a domingo a partir de qualquer dia da semana", () => {
    const grid = buildWeekGrid("2026-11-12");
    expect(grid.map((d) => d.date)).toEqual([
      "2026-11-09",
      "2026-11-10",
      "2026-11-11",
      "2026-11-12",
      "2026-11-13",
      "2026-11-14",
      "2026-11-15",
    ]);
    expect(grid[0]).toEqual({ date: "2026-11-09", dayOfMonth: "09", weekdayLabel: "seg" });
    expect(grid[6].weekdayLabel).toBe("dom");
  });

  it("atravessa a virada de mês", () => {
    const grid = buildWeekGrid("2026-10-31");
    expect(grid[0].date).toBe("2026-10-26");
    expect(grid[6].date).toBe("2026-11-01");
  });
});
