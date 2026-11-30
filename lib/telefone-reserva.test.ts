import { describe, expect, it } from "vitest";
import { formatarTelefoneReserva } from "./telefone-reserva";

describe("formatarTelefoneReserva", () => {
  it("formata celular nacional com DDD", () => {
    expect(formatarTelefoneReserva("11988887777")).toBe("(11) 98888-7777");
  });

  it("formata fixo nacional com DDD (8 dígitos)", () => {
    expect(formatarTelefoneReserva("1133334444")).toBe("(11) 3333-4444");
  });

  it("vai formatando enquanto o cliente digita", () => {
    expect(formatarTelefoneReserva("")).toBe("");
    expect(formatarTelefoneReserva("1")).toBe("(1");
    expect(formatarTelefoneReserva("11")).toBe("(11");
    expect(formatarTelefoneReserva("119")).toBe("(11) 9");
    expect(formatarTelefoneReserva("11988")).toBe("(11) 988");
  });

  it("ignora caracteres que não são dígitos ao reformatar", () => {
    expect(formatarTelefoneReserva("(11) 98888-7777")).toBe("(11) 98888-7777");
    expect(formatarTelefoneReserva("11 9 8888 7777")).toBe("(11) 98888-7777");
  });

  it("reconhece o código do Brasil quando vem com +", () => {
    expect(formatarTelefoneReserva("+5511988887777")).toBe("+55 (11) 98888-7777");
    expect(formatarTelefoneReserva("+55")).toBe("+55");
  });

  it("não mexe em número internacional de outro país", () => {
    expect(formatarTelefoneReserva("+1 555 1234")).toBe("+1 555 1234");
  });

  it("DDD 55 (RS) com 11 dígitos não é tomado por código do país", () => {
    expect(formatarTelefoneReserva("55999998888")).toBe("(55) 99999-8888");
  });

  it("devolve o valor digitado quando passa de 11 dígitos nacionais", () => {
    expect(formatarTelefoneReserva("119888877771234")).toBe("119888877771234");
  });
});
