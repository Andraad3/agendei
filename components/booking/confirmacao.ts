import "server-only";

/**
 * Resumo da reserva confirmada, guardado num cookie httpOnly de curta duração.
 *
 * Por que cookie e não querystring: o `anon` não lê `bookings`, então a página de
 * confirmação precisa do id e de quem é o profissional/serviço. Com cookie, nenhum dado
 * pessoal (nem o primeiro nome) vai para a URL, o histórico ou logs de acesso. O cookie
 * fica restrito ao caminho `/[slug]/confirmado` e expira em 10 minutos.
 */

export const NOME_COOKIE_CONFIRMACAO = "agendei_confirmacao";
export const VALIDADE_CONFIRMACAO_SEGUNDOS = 600;

export type ResumoConfirmacao = {
  slug: string;
  bookingId: string;
  servicoId: string;
  staffId: string;
  inicio: string;
  fim?: string;
  preco?: number;
  primeiroNome: string;
};

export function caminhoConfirmacao(slug: string): string {
  return `/${slug}/confirmado`;
}

export function serializarConfirmacao(resumo: ResumoConfirmacao): string {
  return JSON.stringify(resumo);
}

/** Lê o cookie com segurança: valor ausente, corrompido ou de outro negócio vira `null`. */
export function lerConfirmacao(valor: string | undefined, slugEsperado: string): ResumoConfirmacao | null {
  if (!valor) return null;
  try {
    const dados = JSON.parse(valor) as Partial<ResumoConfirmacao>;
    const campos = [dados.slug, dados.bookingId, dados.servicoId, dados.staffId, dados.inicio, dados.primeiroNome];
    if (campos.some((c) => typeof c !== "string" || c.length === 0)) return null;
    if (dados.slug !== slugEsperado || !dados.inicio || !Number.isFinite(Date.parse(dados.inicio))) return null;
    if (![dados.bookingId, dados.servicoId, dados.staffId].every((id) =>
      id && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id),
    )) return null;
    if (dados.fim !== undefined && (typeof dados.fim !== "string" || !Number.isFinite(Date.parse(dados.fim)))) return null;
    if (dados.preco !== undefined && (!Number.isSafeInteger(dados.preco) || dados.preco < 0)) return null;
    return dados as ResumoConfirmacao;
  } catch {
    return null;
  }
}
