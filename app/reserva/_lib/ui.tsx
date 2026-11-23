import type { ReactNode } from "react";
import Link from "next/link";
import { formatarDataLonga, formatarDuracao, formatarHora } from "@/components/booking/datas";
import { BOTAO_PRIMARIO, CARTAO, estiloDestaque } from "@/components/booking/estilos";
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

export function Aviso({ tipo, texto }: { tipo: "ok" | "erro"; texto: string }) {
  const estilo =
    tipo === "ok"
      ? "bg-success-bg text-success"
      : "bg-warning-bg text-warning-text";
  return (
    <p role={tipo === "erro" ? "alert" : "status"} className={`rounded-xl p-3 text-base ${estilo}`}>
      {texto}
    </p>
  );
}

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
  return (
    <section className={`${CARTAO} space-y-4 text-center`}>
      <h1 className="text-xl font-semibold">Não conseguimos abrir esta reserva</h1>
      <p className="text-muted">{texto}</p>
    </section>
  );
}

/** Resumo do atendimento no fuso do negócio (a conversão para o fuso acontece só aqui). */
export function ResumoReserva({ reserva, titulo }: { reserva: ReservaGerenciavel; titulo: string }) {
  return (
    <section className={`${CARTAO} space-y-4`} style={estiloDestaque(reserva.accentColor)}>
      <div className="space-y-1">
        <p className="flex items-center gap-2 text-sm text-subtle"><span className="flex size-9 items-center justify-center rounded-full text-xs font-bold" style={{ backgroundColor: "var(--accent)", color: "var(--accent-texto)" }}>{reserva.negocioNome.split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase()}</span>{reserva.negocioNome}</p>
        <h2 className="text-xl font-semibold tracking-tight">{titulo}</h2>
      </div>
      <dl className="space-y-3 text-base">
        <Linha titulo="Serviço" valor={`${reserva.servicoNome} (${formatarDuracao(reserva.servicoDuracaoMinutos)})`} />
        <Linha titulo="Profissional" valor={reserva.staffNome} />
        <Linha
          titulo="Quando"
          valor={`${formatarDataLonga(reserva.inicio, reserva.fuso)} às ${formatarHora(reserva.inicio, reserva.fuso)}`}
        />
      </dl>
    </section>
  );
}

export function Linha({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border pb-3 last:border-0">
      <dt className="text-sm text-subtle">{titulo}</dt>
      <dd className="font-medium">{valor}</dd>
    </div>
  );
}

export function LinkPrimario({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={BOTAO_PRIMARIO}>
      {children}
    </Link>
  );
}
