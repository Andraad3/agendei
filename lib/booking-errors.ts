/**
 * Traduz os `hint`s estáveis da RPC `create_booking` (ver a migration) em mensagens
 * para o cliente. Função pura, sem dependência de Next ou do Supabase.
 */

export const MENSAGENS_RESERVA = {
  slot_taken: "Esse horário acabou de ser ocupado, escolha outro.",
  min_notice: "Esse horário já passou ou não tem a antecedência mínima. Escolha outro.",
  outside_working_hours: "O profissional não atende neste horário. Escolha outro.",
  time_off: "O profissional está indisponível neste horário. Escolha outro.",
  invalid_service: "Este serviço não está mais disponível.",
  invalid_staff: "Este profissional não está mais disponível.",
  staff_service_mismatch: "Este profissional não realiza este serviço.",
  invalid_customer: "Confira seu nome, e-mail e telefone.",
  invalid_start: "Horário inválido. Escolha outro.",
  invalid_business: "Esta página de reservas não está disponível.",
  // Cancelar e remarcar (T7)
  not_found: "Esta reserva não foi encontrada.",
  not_confirmed: "Esta reserva não está mais confirmada.",
  cancel_notice: "O prazo para cancelar ou remarcar esta reserva terminou.",
} as const satisfies Record<string, string>;

export type HintReserva = keyof typeof MENSAGENS_RESERVA;

const MENSAGEM_PADRAO = "Não foi possível concluir a reserva. Tente novamente.";

export function ehHintReserva(valor: unknown): valor is HintReserva {
  return typeof valor === "string" && Object.prototype.hasOwnProperty.call(MENSAGENS_RESERVA, valor);
}

/** Mensagem em português para um hint da RPC (ou a mensagem genérica, se desconhecido). */
export function mensagemErroReserva(hint: unknown): string {
  return ehHintReserva(hint) ? MENSAGENS_RESERVA[hint] : MENSAGEM_PADRAO;
}

/** Conflito de horário: o slot foi ocupado entre a leitura e a gravação. */
export function ehConflitoDeHorario(hint: unknown): boolean {
  return hint === "slot_taken";
}

/**
 * Extrai o `hint` de um erro retornado pelo cliente do Supabase (`{ hint, message, code }`),
 * ou `null` se não houver.
 */
export function extrairHint(erro: unknown): string | null {
  if (typeof erro !== "object" || erro === null || !("hint" in erro)) return null;
  const hint = (erro as { hint: unknown }).hint;
  return typeof hint === "string" && hint.length > 0 ? hint : null;
}
