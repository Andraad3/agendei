/**
 * URLs da reserva. O estado do fluxo fica na querystring, então o link é compartilhável
 * e o botão voltar do navegador funciona sem estado no cliente.
 */
export type ParamsReserva = {
  servico?: string;
  profissional?: string;
  dia?: string;
  inicio?: string;
  erro?: string;
};

const ORDEM: (keyof ParamsReserva)[] = ["servico", "profissional", "dia", "inicio", "erro"];

export function montarUrl(slug: string, params: ParamsReserva = {}): string {
  const qs = new URLSearchParams();
  for (const chave of ORDEM) {
    const valor = params[chave];
    if (valor) qs.set(chave, valor);
  }
  const texto = qs.toString();
  return texto ? `/${slug}?${texto}` : `/${slug}`;
}
