import { describe, expect, it } from "vitest";
import { DDD_DA_DEMO, telefoneDaDemo, whatsappDaDemo } from "../../scripts/demo/telefones";

// Telefones da demo: DDD não atribuído no Brasil, formato aceito pela validação (10 a 13 dígitos).

/** DDDs que a ANATEL não atribuiu a nenhuma região (lista de referência). */
const DDD_NAO_ATRIBUIDOS = new Set(["10", "20", "23", "25", "26", "29", "30", "36", "39", "40", "50", "52", "56", "57", "58", "59", "60", "70", "72", "76", "78", "80", "90"]);

/** Mesma regra do formulário de reserva (lib/validation/booking.ts). */
const formatoAceito = (valor: string) => /^\+?[\d\s()-]+$/.test(valor) && valor.replace(/\D/g, "").length >= 10 && valor.replace(/\D/g, "").length <= 13;

describe("telefones da demonstração", () => {
  it("o DDD da demo não é atribuído a nenhuma região", () => {
    expect(DDD_NAO_ATRIBUIDOS.has(DDD_DA_DEMO)).toBe(true);
  });

  it("cliente fictício: +55 DDD 9 + 8 dígitos, aceito pela validação", () => {
    for (const n of [1, 42, 999]) {
      const tel = telefoneDaDemo(n);
      expect(tel).toMatch(new RegExp(`^\\+55${DDD_DA_DEMO}9\\d{8}$`));
      expect(formatoAceito(tel)).toBe(true);
    }
  });

  it("WhatsApp do botão público aponta para o mesmo DDD não atribuído", () => {
    const numero = whatsappDaDemo();
    expect(numero.startsWith(`55${DDD_DA_DEMO}`)).toBe(true);
    expect(DDD_NAO_ATRIBUIDOS.has(numero.slice(2, 4))).toBe(true);
    expect(numero).toMatch(/^\d{12,13}$/);
  });
});
