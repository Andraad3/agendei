/**
 * Telefones da demonstração. O DDD 10 não é atribuído a nenhuma região no Brasil, então nenhum
 * número da demo cai em um celular de uma pessoa real. O formato (55 + DDD + 9 + 8 dígitos) é o que
 * a validação do formulário aceita (10 a 13 dígitos, com DDD) e o que o banco guarda.
 */

/** DDD não atribuído (ANATEL). Todos os telefones e o WhatsApp da demo usam este. */
export const DDD_DA_DEMO = "10";

/** Celular de cliente fictício, no formato +55 10 9 xxxxxxxx. `n` vira os 8 últimos dígitos. */
export function telefoneDaDemo(n: number): string {
  return `+55${DDD_DA_DEMO}9${String(n).padStart(8, "0")}`;
}

/** Número do WhatsApp do negócio (só dígitos, com 55), como o botão público espera. */
export function whatsappDaDemo(): string {
  return `55${DDD_DA_DEMO}900000000`;
}
