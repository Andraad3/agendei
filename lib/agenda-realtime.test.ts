import { describe, expect, it } from "vitest";
import type { AgendaBooking } from "@/lib/agenda";
import {
  applyBookingChange,
  isWithinRange,
  realtimeRowToAgendaBooking,
  sortBookings,
  toAgendaBooking,
  type RealtimeBookingRow,
} from "@/lib/agenda-realtime";

// Dia de 10/11/2026 em UTC: intervalo [00:00, 24:00) (em São Paulo seria 03:00 UTC a 03:00 UTC).
const RANGE = { from: "2026-11-10T00:00:00.000Z", to: "2026-11-11T00:00:00.000Z" };

function booking(id: string, startIso: string, minutes = 30, name = `Cliente ${id}`): AgendaBooking {
  const start = new Date(startIso);
  const end = new Date(start.getTime() + minutes * 60_000);
  return {
    id,
    start: start.toISOString(),
    end: end.toISOString(),
    customerName: name,
    customerPhone: "+5511999999999",
    serviceName: "Corte",
    staffName: "Zé",
  };
}

const upsert = (b: AgendaBooking, confirmed = true) => ({ type: "upsert" as const, booking: b, confirmed });

describe("applyBookingChange", () => {
  it("insert confirmado dentro do intervalo entra na lista", () => {
    const next = applyBookingChange([], upsert(booking("a", "2026-11-10T12:00:00Z")), RANGE);
    expect(next.map((b) => b.id)).toEqual(["a"]);
  });

  it("insert fora do intervalo visível é ignorado", () => {
    const next = applyBookingChange([], upsert(booking("a", "2026-11-12T12:00:00Z")), RANGE);
    expect(next).toEqual([]);
  });

  it("insert que só encosta no fim do intervalo (exclusivo) é ignorado", () => {
    const next = applyBookingChange([], upsert(booking("a", "2026-11-11T00:00:00Z")), RANGE);
    expect(next).toEqual([]);
  });

  it("reserva que começa antes do intervalo e termina dentro dele entra", () => {
    const next = applyBookingChange([], upsert(booking("a", "2026-11-09T23:45:00Z", 30)), RANGE);
    expect(next.map((b) => b.id)).toEqual(["a"]);
  });

  it("insert não confirmado não entra", () => {
    const next = applyBookingChange([], upsert(booking("a", "2026-11-10T12:00:00Z"), false), RANGE);
    expect(next).toEqual([]);
  });

  it("evento duplicado não duplica o item (chave = id)", () => {
    const b = booking("a", "2026-11-10T12:00:00Z");
    const once = applyBookingChange([], upsert(b), RANGE);
    const twice = applyBookingChange(once, upsert(b), RANGE);
    expect(twice).toEqual(once);
    expect(twice).toHaveLength(1);
  });

  it("insert repetido com dados mais novos substitui o item antigo", () => {
    const old = booking("a", "2026-11-10T12:00:00Z", 30, "Antigo");
    const fresh = booking("a", "2026-11-10T12:00:00Z", 30, "Novo");
    const next = applyBookingChange([old], upsert(fresh), RANGE);
    expect(next).toEqual([fresh]);
  });

  it("cancelamento (update para status não confirmado) remove o item", () => {
    const b = booking("a", "2026-11-10T12:00:00Z");
    const next = applyBookingChange([b], upsert(b, false), RANGE);
    expect(next).toEqual([]);
  });

  it("cancelamento de item que não está na lista não faz nada", () => {
    const other = booking("b", "2026-11-10T13:00:00Z");
    const next = applyBookingChange([other], upsert(booking("a", "2026-11-10T12:00:00Z"), false), RANGE);
    expect(next).toEqual([other]);
  });

  it("remarcação de período move o item e mantém a ordenação", () => {
    const a = booking("a", "2026-11-10T12:00:00Z");
    const b = booking("b", "2026-11-10T13:00:00Z");
    const moved = booking("a", "2026-11-10T15:00:00Z");
    const next = applyBookingChange([a, b], upsert(moved), RANGE);
    expect(next.map((x) => x.id)).toEqual(["b", "a"]);
    expect(next[1]).toEqual(moved);
  });

  it("remarcação para fora do intervalo visível remove o item", () => {
    const a = booking("a", "2026-11-10T12:00:00Z");
    const next = applyBookingChange([a], upsert(booking("a", "2026-11-12T12:00:00Z")), RANGE);
    expect(next).toEqual([]);
  });

  it("troca de profissional (mesmo período, outro nome) atualiza o item", () => {
    const a = booking("a", "2026-11-10T12:00:00Z");
    const trocado = { ...a, staffName: "Carlos" };
    const next = applyBookingChange([a], upsert(trocado), RANGE);
    expect(next).toEqual([trocado]);
  });

  it("delete remove o item; delete de id desconhecido não altera nada", () => {
    const a = booking("a", "2026-11-10T12:00:00Z");
    const b = booking("b", "2026-11-10T13:00:00Z");
    expect(applyBookingChange([a, b], { type: "delete", id: "a" }, RANGE)).toEqual([b]);
    expect(applyBookingChange([a, b], { type: "delete", id: "zzz" }, RANGE)).toEqual([a, b]);
  });

  it("delete repetido é idempotente", () => {
    const a = booking("a", "2026-11-10T12:00:00Z");
    const once = applyBookingChange([a], { type: "delete", id: "a" }, RANGE);
    expect(applyBookingChange(once, { type: "delete", id: "a" }, RANGE)).toEqual([]);
  });

  it("não altera a lista de entrada", () => {
    const a = booking("a", "2026-11-10T12:00:00Z");
    const input = [a];
    applyBookingChange(input, { type: "delete", id: "a" }, RANGE);
    expect(input).toEqual([a]);
  });

  it("mantém a ordenação por início mesmo com eventos fora de ordem", () => {
    let list: AgendaBooking[] = [];
    list = applyBookingChange(list, upsert(booking("c", "2026-11-10T15:00:00Z")), RANGE);
    list = applyBookingChange(list, upsert(booking("a", "2026-11-10T09:00:00Z")), RANGE);
    list = applyBookingChange(list, upsert(booking("b", "2026-11-10T12:00:00Z")), RANGE);
    expect(list.map((b) => b.id)).toEqual(["a", "b", "c"]);
  });
});

describe("sortBookings", () => {
  it("ordena por início e desempata pelo id, de forma estável", () => {
    const x = booking("x", "2026-11-10T12:00:00Z");
    const y = booking("y", "2026-11-10T12:00:00Z");
    const z = booking("a", "2026-11-10T11:00:00Z");
    expect(sortBookings([y, x, z]).map((b) => b.id)).toEqual(["a", "x", "y"]);
  });

  it("compara instantes, não strings (offsets diferentes)", () => {
    const earlier = booking("e", "2026-11-10T12:00:00Z");
    const later = booking("l", "2026-11-10T11:30:00-01:00"); // = 12:30Z
    expect(sortBookings([later, earlier]).map((b) => b.id)).toEqual(["e", "l"]);
  });
});

describe("isWithinRange", () => {
  it("usa intervalo semiaberto [from, to)", () => {
    expect(isWithinRange(booking("a", "2026-11-10T23:59:00Z"), RANGE)).toBe(true);
    expect(isWithinRange(booking("a", "2026-11-09T23:00:00Z", 60), RANGE)).toBe(false);
    expect(isWithinRange(booking("a", "2026-11-09T23:00:00Z", 61), RANGE)).toBe(true);
  });
});

describe("conversão de linhas", () => {
  const row: RealtimeBookingRow = {
    id: "r1",
    business_id: "b1",
    staff_id: "s1",
    service_id: "v1",
    period: '["2026-11-10 12:00:00+00","2026-11-10 12:30:00+00")',
    status: "confirmed",
    customer_name: "Fulano",
    customer_phone: "+5511999990000",
  };

  it("monta a reserva com os nomes dos mapas", () => {
    const b = realtimeRowToAgendaBooking(row, {
      serviceNames: { v1: "Corte" },
      staffNames: { s1: "Zé" },
    });
    expect(b).toEqual({
      id: "r1",
      start: "2026-11-10T12:00:00.000Z",
      end: "2026-11-10T12:30:00.000Z",
      customerName: "Fulano",
      customerPhone: "+5511999990000",
      serviceName: "Corte",
      staffName: "Zé",
    });
  });

  it("devolve null quando falta o nome de serviço ou de profissional (o chamador busca no navegador)", () => {
    expect(realtimeRowToAgendaBooking(row, { serviceNames: {}, staffNames: { s1: "Zé" } })).toBeNull();
    expect(realtimeRowToAgendaBooking(row, { serviceNames: { v1: "Corte" }, staffNames: {} })).toBeNull();
  });

  it("devolve null para período ilegível", () => {
    expect(
      realtimeRowToAgendaBooking(
        { ...row, period: "lixo" },
        { serviceNames: { v1: "Corte" }, staffNames: { s1: "Zé" } },
      ),
    ).toBeNull();
  });

  it("toAgendaBooking usa rótulos padrão quando o join vem nulo", () => {
    const b = toAgendaBooking({
      id: "r2",
      period: '["2026-11-10 12:00:00+00","2026-11-10 12:30:00+00")',
      customer_name: "Ana",
      customer_phone: "1",
      services: null,
      staff: null,
    });
    expect(b?.serviceName).toBe("Serviço");
    expect(b?.staffName).toBe("Profissional");
  });
});
