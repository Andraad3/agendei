import { apareceNaAgenda } from "@/lib/agenda";

/**
 * Regra do tempo real do profissional (função pura, sem banco).
 *
 * O hub entrega só ids (`booking_changes`). A rota busca cada reserva com `withStaff`: se a RLS
 * não devolve a linha, ela não é do profissional. Esta função decide o que vai para o navegador:
 *
 *   - reserva do profissional visível na agenda (confirmada, concluída, falta) → envia e passa a
 *     ser "conhecida";
 *   - reserva do profissional que saiu da agenda (cancelada, ou DELETE) → envia a remoção só se
 *     o navegador já tinha o id (conhecida); senão ignora;
 *   - reserva de colega (a RLS não devolve) → nunca envia, nem a remoção, a menos que o id seja
 *     conhecido (o que só acontece se ele já foi do profissional).
 *
 * Assim nenhum id de reserva de colega chega ao navegador.
 */

export type OperacaoReserva = "INSERT" | "UPDATE" | "DELETE";

/**
 * `reserva`: a linha como a RLS devolveu (null se não é visível ao profissional). `conhecidas`:
 * ids que o navegador já recebeu/mostra; é atualizado no lugar.
 * Devolve true se o evento deve ser enviado ao navegador.
 */
export function deveEnviarEvento(
  operacao: OperacaoReserva,
  id: string,
  reserva: { status: string } | null,
  conhecidas: Set<string>,
): boolean {
  const visivelDoProfissional = operacao !== "DELETE" && reserva !== null && apareceNaAgenda(reserva.status);
  if (visivelDoProfissional) {
    conhecidas.add(id);
    return true;
  }
  // Saiu da agenda do profissional (ou nunca foi dele): só avisa se o navegador tinha o id.
  if (conhecidas.has(id)) {
    conhecidas.delete(id);
    return true;
  }
  return false;
}
