import "server-only";
import { connection } from "next/server";
import { situacaoDaReserva, type Situacao } from "@/lib/booking-manage";
import { obterSegredoDoToken, verifyBookingToken } from "@/lib/booking-token";
import { urlDaFoto } from "@/lib/fotos/url";
import { buscarParaGerenciar } from "./acoes-reserva";

/**
 * Carrega a reserva a partir do token do link (T7). O servidor verifica a assinatura e a
 * validade ANTES de qualquer consulta; só então lê com o papel agendei_worker.
 */

export type ReservaGerenciavel = {
  id: string;
  businessId: string;
  negocioNome: string;
  negocioSlug: string;
  accentColor: string;
  fuso: string;
  foto: string | null;
  banner: string | null;
  tint: string | null;
  fotoProfissional: string | null;
  preco?: number;
  antecedenciaMinutos: number;
  servicoId: string;
  servicoNome: string;
  servicoDuracaoMinutos: number;
  staffId: string;
  staffNome: string;
  status: string;
  inicio: Date;
  fim: Date;
  primeiroNome: string;
};

export type CarregamentoReserva =
  | { ok: true; reserva: ReservaGerenciavel; situacao: Situacao }
  | { ok: false; motivo: "invalido" | "expirado" | "nao_encontrada" };

export async function carregarReserva(token: string): Promise<CarregamentoReserva> {
  // Lê o relógio: a página só existe no pedido, nunca no pré-render.
  await connection();

  const verificacao = verifyBookingToken(token, obterSegredoDoToken(), new Date());
  if (!verificacao.ok) {
    return { ok: false, motivo: verificacao.reason === "expired" ? "expirado" : "invalido" };
  }

  const [linha] = await buscarParaGerenciar(verificacao.bookingId);
  if (!linha) return { ok: false, motivo: "nao_encontrada" };

  const inicio = new Date(linha.starts_at);
  const reserva: ReservaGerenciavel = {
    id: linha.booking_id,
    businessId: linha.business_id,
    negocioNome: linha.business_name,
    negocioSlug: linha.business_slug,
    accentColor: linha.accent_color,
    foto: urlDaFoto(linha.photo_key),
    banner: urlDaFoto(linha.banner_key),
    tint: linha.banner_tint,
    fotoProfissional: urlDaFoto(linha.staff_photo_key),
    preco: linha.price_cents ?? undefined,
    fuso: linha.business_timezone,
    antecedenciaMinutos: linha.cancel_notice_minutes,
    servicoId: linha.service_id,
    servicoNome: linha.service_name,
    servicoDuracaoMinutos: linha.service_duration_minutes,
    staffId: linha.staff_id,
    staffNome: linha.staff_name,
    status: linha.status,
    inicio,
    fim: new Date(linha.ends_at),
    primeiroNome: linha.customer_first_name,
  };

  const situacao = situacaoDaReserva({
    status: reserva.status,
    inicio,
    agora: new Date(),
    antecedenciaMinutos: reserva.antecedenciaMinutos,
  });
  return { ok: true, reserva, situacao };
}

/** Caminho da tela de gerenciamento para um token. */
export function caminhoReserva(token: string): string {
  return `/reserva/${token}`;
}
