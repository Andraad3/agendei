/**
 * Passo atual do fluxo de reserva, lido da URL. Função pura, usada pelo rastreador do cliente.
 *
 * A ordem é a da página: serviço → profissional → dia → horário (`inicio`, que vira o passo
 * "dados"). Sem serviço escolhido, não há passo (é a página inicial: só o page_view). Na página
 * de confirmação, o passo é "confirmado".
 */
import type { PassoDoEvento } from "./tipos";

export type ParametrosDoFluxo = {
  servico?: string | null;
  profissional?: string | null;
  dia?: string | null;
  inicio?: string | null;
};

export function passoDaReserva(caminho: string, parametros: ParametrosDoFluxo): PassoDoEvento | null {
  if (caminho.endsWith("/confirmado")) return "confirmado";
  if (!parametros.servico) return null;
  if (!parametros.profissional) return "profissional";
  if (!parametros.dia) return "dia";
  if (!parametros.inicio) return "horario";
  return "dados";
}
