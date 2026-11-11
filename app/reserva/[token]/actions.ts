"use server";

import { redirect } from "next/navigation";
import { obterSegredoDoToken, verifyBookingToken } from "@/lib/booking-token";
import { pgHint } from "@/lib/db/client";
import { lerFormularioRemarcacao } from "@/lib/validation/remarcacao";
import { cancelarPorId, remarcarPorId } from "../_lib/acoes-reserva";
import { caminhoReserva } from "../_lib/reserva";

/**
 * Ações do cliente pelo link (T7). Cada uma verifica o token de novo: a action pode ser
 * chamada com qualquer argumento, então a assinatura é conferida aqui, não só na página.
 * Todas terminam com redirect (o redirect lança exceção do Next: não envolver em try).
 */

/** Id da reserva se o token for válido; senão `null`. */
function idDoToken(token: string): string | null {
  const verificacao = verifyBookingToken(token, obterSegredoDoToken(), new Date());
  return verificacao.ok ? verificacao.bookingId : null;
}

/** Hint da RPC → código curto na querystring (a tela traduz para a mensagem). */
function codigoDeErro(hint: string | null): string {
  switch (hint) {
    case "cancel_notice":
      return "prazo";
    case "not_confirmed":
      return "nao_confirmada";
    case "not_found":
      return "nao_encontrada";
    default:
      return "falha";
  }
}

export async function cancelarReserva(token: string): Promise<void> {
  const caminho = caminhoReserva(token);
  const id = idDoToken(token);
  if (!id) redirect(caminho);

  try {
    await cancelarPorId(id);
  } catch (err) {
    redirect(`${caminho}?erro=${codigoDeErro(pgHint(err))}`);
  }

  redirect(`${caminho}?aviso=cancelada`);
}

export async function remarcarReserva(token: string, form: FormData): Promise<void> {
  const caminho = caminhoReserva(token);
  const id = idDoToken(token);
  if (!id) redirect(caminho);

  const lido = lerFormularioRemarcacao(form);
  if (!lido.success) redirect(`${caminho}/remarcar?erro=falha`);
  const dados = lido.data;

  // "Qualquer profissional": tenta cada candidato do horário; só `slot_taken` passa para o próximo.
  for (const staffId of dados.candidatos) {
    try {
      await remarcarPorId(id, dados.inicio, staffId);
    } catch (err) {
      const hint = pgHint(err);
      if (hint !== "slot_taken") redirect(`${caminho}?erro=${codigoDeErro(hint)}`);
      continue;
    }
    redirect(`${caminho}?aviso=remarcada`);
  }

  // Ninguém livre: volta ao seletor do mesmo dia, com a lista recarregada e um aviso.
  redirect(`${caminho}/remarcar?dia=${dados.dia}&profissional=${dados.profissional}&erro=indisponivel`);
}
