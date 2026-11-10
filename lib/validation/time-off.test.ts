import { describe, expect, it } from "vitest";
import { makeTimeOffSchema } from "@/lib/validation/time-off";

const schema = makeTimeOffSchema("America/Sao_Paulo");

describe("makeTimeOffSchema", () => {
  it("converte início e fim da hora local do negócio para UTC", () => {
    const parsed = schema.parse({ startsAt: "2026-11-10T12:00", endsAt: "2026-11-10T13:30" });
    expect(parsed.start.toISOString()).toBe("2026-11-10T15:00:00.000Z");
    expect(parsed.end.toISOString()).toBe("2026-11-10T16:30:00.000Z");
  });

  it("recusa fim igual ou anterior ao início", () => {
    const result = schema.safeParse({ startsAt: "2026-11-10T12:00", endsAt: "2026-11-10T12:00" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["endsAt"]);
  });

  it("recusa datas inexistentes e formatos fora do datetime-local", () => {
    expect(schema.safeParse({ startsAt: "2026-02-30T10:00", endsAt: "2026-03-01T10:00" }).success).toBe(false);
    expect(schema.safeParse({ startsAt: "10/11/2026 10:00", endsAt: "2026-11-11T10:00" }).success).toBe(false);
  });

  it("recusa bloqueio de mais de um ano", () => {
    expect(
      schema.safeParse({ startsAt: "2026-01-01T00:00", endsAt: "2027-06-01T00:00" }).success,
    ).toBe(false);
  });

  it("usa o fuso passado: o mesmo horário local vira outro UTC em Nova York", () => {
    const ny = makeTimeOffSchema("America/New_York").parse({
      startsAt: "2026-11-10T12:00",
      endsAt: "2026-11-10T13:00",
    });
    expect(ny.start.toISOString()).toBe("2026-11-10T17:00:00.000Z");
  });
});
