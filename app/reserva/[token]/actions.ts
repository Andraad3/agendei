"use server";

import { redirect } from "next/navigation";
import { extrairHint } from "@/lib/booking-errors";
import { obterSegredoDoToken, verifyBookingToken } from "@/lib/booking-token";
import { createAdminClient } from "@/lib/supabase/admin";
import { lerFormularioRemarcacao } from "@/lib/validation/remarcacao";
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

  const { error } = await createAdminClient().rpc("cancel_booking", { p_booking_id: id });
  if (error) redirect(`${caminho}?erro=${codigoDeErro(extrairHint(error))}`);

  redirect(`${caminho}?aviso=cancelada`);
}

export async function remarcarReserva(token: string, form: FormData): Promise<void> {
  const caminho = caminhoReserva(token);
  const id = idDoToken(token);
  if (!id) redirect(caminho);

  const lido = lerFormularioRemarcacao(form);
  if (!lido.success) redirect(`${caminho}/remarcar?erro=falha`);
  const dados = lido.data;

  const admin = createAdminClient();
  // "Qualquer profissional": tenta cada candidato do horário; só `slot_taken` passa para o próximo.
  for (const staffId of dados.candidatos) {
    const { error } = await admin.rpc("reschedule_booking", {
      p_booking_id: id,
      p_new_start: dados.inicio,
      p_new_staff_id: staffId,
    });
    if (!error) redirect(`${caminho}?aviso=remarcada`);

    const hint = extrairHint(error);
    if (hint !== "slot_taken") redirect(`${caminho}?erro=${codigoDeErro(hint)}`);
  }

  // Ninguém livre: volta ao seletor do mesmo dia, com a lista recarregada e um aviso.
  redirect(`${caminho}/remarcar?dia=${dados.dia}&profissional=${dados.profissional}&erro=indisponivel`);
}
