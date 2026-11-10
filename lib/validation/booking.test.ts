import { describe, expect, it } from "vitest";
import { dia, dadosClienteSchema, instante, lerFormularioReserva } from "./booking";

const SERVICO = "11111111-1111-4111-8111-111111111111";
const STAFF_A = "22222222-2222-4222-8222-222222222222";
const STAFF_B = "33333333-3333-4333-8333-333333333333";

function formulario(campos: Record<string, string>) {
  const form = new FormData();
  for (const [chave, valor] of Object.entries(campos)) form.set(chave, valor);
  return form;
}

const valido = {
  slug: "barbearia-do-ze",
  servicoId: SERVICO,
  profissional: "any",
  dia: "2026-11-12",
  inicio: "2026-11-12T12:00:00.000Z",
  staffIds: `${STAFF_A},${STAFF_B}`,
  nome: "  Maria Souza ",
  email: "  Maria@Example.COM ",
  telefone: "(11) 99999-0000",
};

describe("dadosClienteSchema", () => {
  it("aceita dados válidos e normaliza nome e e-mail", () => {
    const r = dadosClienteSchema.parse({
      nome: "  Maria Souza ",
      email: "  Maria@Example.COM ",
      telefone: "+55 (11) 99999-0000",
    });
    expect(r).toEqual({
      nome: "Maria Souza",
      email: "maria@example.com",
      telefone: "+55 (11) 99999-0000",
    });
  });

  it("rejeita nome curto demais", () => {
    expect(dadosClienteSchema.safeParse({ nome: "A", email: "a@b.co", telefone: "11999990000" }).success).toBe(false);
  });

  it("rejeita e-mail inválido", () => {
    expect(dadosClienteSchema.safeParse({ nome: "Ana", email: "ana@", telefone: "11999990000" }).success).toBe(false);
  });

  it("exige 10 a 13 dígitos no telefone", () => {
    const base = { nome: "Ana", email: "ana@example.com" };
    expect(dadosClienteSchema.safeParse({ ...base, telefone: "99999" }).success).toBe(false);
    expect(dadosClienteSchema.safeParse({ ...base, telefone: "1199999000012345" }).success).toBe(false);
    expect(dadosClienteSchema.safeParse({ ...base, telefone: "(11) 3333-4444" }).success).toBe(true);
  });

  it("rejeita telefone com letras", () => {
    expect(dadosClienteSchema.safeParse({ nome: "Ana", email: "ana@example.com", telefone: "11 9999 abcd" }).success).toBe(false);
  });
});

describe("lerFormularioReserva", () => {
  it("lê o formulário completo e separa os candidatos", () => {
    const r = lerFormularioReserva(formulario(valido));
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.candidatos).toEqual([STAFF_A, STAFF_B]);
    expect(r.data.profissional).toBe("any");
    expect(r.data.cliente.email).toBe("maria@example.com");
  });

  it("aceita um profissional específico (uuid)", () => {
    const r = lerFormularioReserva(formulario({ ...valido, profissional: STAFF_A, staffIds: STAFF_A }));
    expect(r.success).toBe(true);
  });

  it("rejeita profissional que não é uuid nem 'any'", () => {
    expect(lerFormularioReserva(formulario({ ...valido, profissional: "qualquer" })).success).toBe(false);
  });

  it("rejeita início que não é ISO 8601 com fuso", () => {
    expect(lerFormularioReserva(formulario({ ...valido, inicio: "12/11/2026 12:00" })).success).toBe(false);
    expect(lerFormularioReserva(formulario({ ...valido, inicio: "2026-11-12T12:00:00" })).success).toBe(false);
  });

  it("rejeita lista de candidatos vazia", () => {
    expect(lerFormularioReserva(formulario({ ...valido, staffIds: "" })).success).toBe(false);
  });

  it("rejeita serviço que não é uuid", () => {
    expect(lerFormularioReserva(formulario({ ...valido, servicoId: "corte" })).success).toBe(false);
  });

  it("rejeita slug com maiúsculas ou espaços", () => {
    expect(lerFormularioReserva(formulario({ ...valido, slug: "Barbearia do Zé" })).success).toBe(false);
  });

  it("ignora campos ausentes sem lançar", () => {
    expect(lerFormularioReserva(new FormData()).success).toBe(false);
  });
});

describe("parâmetros de busca", () => {
  it("dia aceita só YYYY-MM-DD real", () => {
    expect(dia("2026-11-12")).toBe("2026-11-12");
    expect(dia("2026-02-30")).toBeUndefined();
    expect(dia("12/11/2026")).toBeUndefined();
    expect(dia(undefined)).toBeUndefined();
  });

  it("instante aceita ISO com fuso e descarta o resto", () => {
    expect(instante("2026-11-12T12:00:00.000Z")).toBe("2026-11-12T12:00:00.000Z");
    expect(instante("lixo")).toBeUndefined();
    expect(instante(undefined)).toBeUndefined();
  });
});
