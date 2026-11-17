import { describe, expect, it } from "vitest";
import { deveEnviarEvento } from "./visibilidade";

const ID = "11111111-1111-4111-8111-111111111111";

describe("deveEnviarEvento: o que o navegador do profissional recebe", () => {
  it("reserva própria confirmada entra e é enviada", () => {
    const conhecidas = new Set<string>();
    expect(deveEnviarEvento("INSERT", ID, { status: "confirmed" }, conhecidas)).toBe(true);
    expect(conhecidas.has(ID)).toBe(true);
  });

  it("reserva de colega (RLS não devolve) nunca é enviada nem vira conhecida", () => {
    const conhecidas = new Set<string>();
    expect(deveEnviarEvento("INSERT", ID, null, conhecidas)).toBe(false);
    expect(deveEnviarEvento("UPDATE", ID, null, conhecidas)).toBe(false);
    expect(conhecidas.size).toBe(0);
  });

  it("DELETE de reserva que o navegador não conhece é ignorado (não vaza id de colega)", () => {
    const conhecidas = new Set<string>();
    expect(deveEnviarEvento("DELETE", ID, null, conhecidas)).toBe(false);
  });

  it("DELETE de reserva conhecida envia a remoção e esquece o id", () => {
    const conhecidas = new Set([ID]);
    expect(deveEnviarEvento("DELETE", ID, null, conhecidas)).toBe(true);
    expect(conhecidas.has(ID)).toBe(false);
  });

  it("reserva própria que foi cancelada: envia a remoção se era conhecida", () => {
    const conhecidas = new Set([ID]);
    expect(deveEnviarEvento("UPDATE", ID, { status: "cancelled" }, conhecidas)).toBe(true);
    expect(conhecidas.has(ID)).toBe(false);
  });

  it("reserva cancelada que nunca foi conhecida é ignorada", () => {
    const conhecidas = new Set<string>();
    expect(deveEnviarEvento("UPDATE", ID, { status: "cancelled" }, conhecidas)).toBe(false);
  });

  it("reserva que o profissional já conhece e continua confirmada: envia (atualização)", () => {
    const conhecidas = new Set([ID]);
    expect(deveEnviarEvento("UPDATE", ID, { status: "confirmed" }, conhecidas)).toBe(true);
    expect(conhecidas.has(ID)).toBe(true);
  });
});

describe("deveEnviarEvento: reservas que ficam na agenda do profissional", () => {
  it("concluída e falta continuam visíveis (enviadas e conhecidas)", () => {
    const conhecidas = new Set<string>();
    expect(deveEnviarEvento("UPDATE", ID, { status: "completed" }, conhecidas)).toBe(true);
    expect(deveEnviarEvento("UPDATE", ID, { status: "no_show" }, conhecidas)).toBe(true);
    expect(conhecidas.has(ID)).toBe(true);
  });

  it("cancelada sai da agenda e a remoção é enviada só se o navegador tinha o id", () => {
    const conhecidas = new Set([ID]);
    expect(deveEnviarEvento("UPDATE", ID, { status: "cancelled" }, conhecidas)).toBe(true);
    expect(conhecidas.has(ID)).toBe(false);
  });
});
