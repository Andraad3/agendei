import "server-only";
import type { ResumoConfirmacao } from "@/components/booking/confirmacao";
import { calendarioReserva } from "@/lib/calendario-reserva";
import { buscarNomeProfissional, buscarServico, type NegocioPublico, type ServicoPublico } from "./consultas";

export type DetalhesDaConfirmacao = {
  servico: ServicoPublico | null;
  profissional: string | null;
  inicio: Date;
  fim: Date | null;
};

/** Serviço, profissional e horário da reserva, para a tela de confirmação e o .ics. */
export async function detalhesDaConfirmacao(negocio: NegocioPublico, resumo: ResumoConfirmacao): Promise<DetalhesDaConfirmacao> {
  const [servico, profissional] = await Promise.all([
    buscarServico(negocio.id, resumo.servicoId),
    buscarNomeProfissional(negocio.id, resumo.staffId),
  ]);
  const inicio = new Date(resumo.inicio);
  const fim = resumo.fim
    ? new Date(resumo.fim)
    : servico ? new Date(inicio.getTime() + servico.duration_minutes * 60_000) : null;
  return { servico, profissional, inicio, fim: fim && fim > inicio ? fim : null };
}

/** Arquivo .ics da reserva, ou null quando não há um intervalo válido para o evento. */
export function icsDaConfirmacao(negocio: NegocioPublico, resumo: ResumoConfirmacao, detalhes: DetalhesDaConfirmacao): string | null {
  if (!detalhes.fim) return null;
  return calendarioReserva({
    id: resumo.bookingId,
    inicio: detalhes.inicio,
    fim: detalhes.fim,
    agora: new Date(),
    titulo: detalhes.servico ? `${detalhes.servico.name} · ${negocio.name}` : negocio.name,
    local: negocio.address,
  });
}
