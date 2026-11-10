import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { lerFormularioRemarcacao } from "./remarcacao";

function form(campos: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

describe("lerFormularioRemarcacao", () => {
  const staff = randomUUID();

  it("aceita um horário válido com um profissional", () => {
    const r = lerFormularioRemarcacao(
      form({ dia: "2026-12-10", inicio: "2026-12-10T15:00:00.000Z", profissional: staff, candidatos: staff }),
    );
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.candidatos).toEqual([staff]);
  });

  it("aceita 'any' e vários candidatos separados por vírgula", () => {
    const outro = randomUUID();
    const r = lerFormularioRemarcacao(
      form({ dia: "2026-12-10", inicio: "2026-12-10T15:00:00-03:00", profissional: "any", candidatos: `${staff}, ${outro}` }),
    );
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.candidatos).toEqual([staff, outro]);
  });

  it("recusa dia, horário, profissional ou candidatos inválidos", () => {
    const base = { dia: "2026-12-10", inicio: "2026-12-10T15:00:00Z", profissional: staff, candidatos: staff };
    expect(lerFormularioRemarcacao(form({ ...base, dia: "10/12" })).success).toBe(false);
    expect(lerFormularioRemarcacao(form({ ...base, inicio: "amanhã" })).success).toBe(false);
    expect(lerFormularioRemarcacao(form({ ...base, profissional: "joao" })).success).toBe(false);
    expect(lerFormularioRemarcacao(form({ ...base, candidatos: "" })).success).toBe(false);
  });
});
