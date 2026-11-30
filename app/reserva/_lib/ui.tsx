import { formatarDataLonga, formatarDuracao, formatarHora } from "@/components/booking/datas";
import { BilheteResumo, MolduraReserva, TituloReserva } from "@/components/booking/moldura";
import { ButtonLink } from "@/components/ui";
import { MENSAGENS_RESERVA } from "@/lib/booking-errors";
import type { ReservaGerenciavel } from "./reserva";

/** Mensagens das telas de gerenciamento, pelos códigos curtos da querystring. */
export const AVISOS: Record<string, string> = {
  cancelada: "Reserva cancelada. O horário já foi liberado.",
  remarcada: "Reserva remarcada. Enviamos a nova confirmação para o seu e-mail.",
};

export const ERROS: Record<string, string> = {
  prazo: MENSAGENS_RESERVA.cancel_notice,
  nao_confirmada: MENSAGENS_RESERVA.not_confirmed,
  nao_encontrada: MENSAGENS_RESERVA.not_found,
  indisponivel: "Esse horário acabou de ser ocupado. Escolha outro, com a lista atualizada.",
  falha: "Não foi possível concluir agora. Tente novamente.",
};

const MOTIVOS_FECHADOS = {
  cancelada: "Esta reserva foi cancelada.",
  encerrada: "Esta reserva já foi encerrada.",
  ja_passou: "O horário desta reserva já passou.",
  prazo: "O prazo para cancelar ou remarcar esta reserva terminou. Entre em contato com o estabelecimento.",
} as const;

export function motivoFechado(motivo: keyof typeof MOTIVOS_FECHADOS): string {
  return MOTIVOS_FECHADOS[motivo];
}

/** Tela de link inválido, expirado ou sem reserva. Mobile-first, com um caminho claro de saída. */
export function TelaErro({ motivo }: { motivo: "invalido" | "expirado" | "nao_encontrada" }) {
  const texto = {
    invalido: "Este link é inválido ou está incompleto. Confira se copiou o endereço inteiro do e-mail.",
    expirado: "Este link expirou, porque o atendimento já começou. Se você remarcou, use o e-mail mais recente.",
    nao_encontrada: "Esta reserva não existe mais.",
  }[motivo];
  // Sem negócio para herdar o tema: cor fixa da identidade (laranja, no tema Bilhete), não o azul padrão.
  return (
    <MolduraReserva cor="orange">
      <section className="mt-12 space-y-5 motion-safe:animate-entrada">
        <TituloReserva>Não conseguimos abrir esta reserva</TituloReserva>
        <p>{texto}</p>
        <ButtonLink href="/" variant="ticket">Ir para o Agendei</ButtonLink>
      </section>
    </MolduraReserva>
  );
}

export function ResumoReserva({ reserva }: { reserva: ReservaGerenciavel }) {
  return (
    <BilheteResumo
      servico={reserva.servicoNome}
      profissional={reserva.staffNome}
      detalhe={formatarDuracao(reserva.servicoDuracaoMinutos)}
      preco={reserva.preco}
      quando={`${formatarDataLonga(reserva.inicio, reserva.fuso)} às ${formatarHora(reserva.inicio, reserva.fuso)}`}
    />
  );
}
