/**
 * URLs do seletor de reserva. O estado do fluxo fica na querystring, então o link é
 * compartilhável e o botão voltar do navegador funciona sem estado no cliente.
 *
 * `caminho` é a URL base do fluxo: `/${slug}` na página pública, ou
 * `/reserva/<token>/remarcar` na remarcação pelo cliente (T7).
 */
export type ParamsReserva = {
  servico?: string;
  profissional?: string;
  dia?: string;
  inicio?: string;
  erro?: string;
};

const ORDEM: (keyof ParamsReserva)[] = ["servico", "profissional", "dia", "inicio", "erro"];

export function montarUrl(caminho: string, params: ParamsReserva = {}): string {
  const qs = new URLSearchParams();
  for (const chave of ORDEM) {
    const valor = params[chave];
    if (valor) qs.set(chave, valor);
  }
  const texto = qs.toString();
  return texto ? `${caminho}?${texto}` : caminho;
}

/** Caminho base da página pública de um negócio. */
export function caminhoPublico(slug: string): string {
  return `/${slug}`;
}
