"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { EstadoReserva } from "@/components/booking/estado";
import {
  caminhoConfirmacao,
  NOME_COOKIE_CONFIRMACAO,
  serializarConfirmacao,
  VALIDADE_CONFIRMACAO_SEGUNDOS,
} from "@/components/booking/confirmacao";
import { ehConflitoDeHorario, extrairHint, mensagemErroReserva } from "@/lib/booking-errors";
import { getAvailability } from "@/lib/db/availability";
import { createPublicClient } from "@/lib/supabase/public";
import { lerFormularioReserva } from "@/lib/validation/booking";

/**
 * Reserva um horário pela RPC `create_booking` (cliente anônimo, sem login).
 *
 * - "Qualquer profissional": tenta o primeiro de `candidatos`; em `slot_taken`, tenta o
 *   próximo antes de desistir. Com profissional específico, só tenta esse.
 * - Em conflito sem candidato livre, devolve a lista recarregada do dia (o formulário
 *   mantém os dados digitados).
 * - Sucesso: grava um resumo em cookie httpOnly e redireciona para a confirmação.
 */
export async function reservarHorario(_anterior: EstadoReserva, form: FormData): Promise<EstadoReserva> {
  const lido = lerFormularioReserva(form);
  if (!lido.success) {
    return { status: "erro", mensagem: lido.error.issues[0]?.message ?? mensagemErroReserva(null) };
  }
  const dados = lido.data;
  const sb = createPublicClient();

  const { data: negocio } = await sb.from("businesses").select("id").eq("slug", dados.slug).maybeSingle();
  if (!negocio) {
    return { status: "erro", mensagem: mensagemErroReserva("invalid_business") };
  }

  const candidatos = dados.profissional === "any" ? dados.candidatos : [dados.profissional];

  for (const staffId of candidatos) {
    const { data, error } = await sb.rpc("create_booking", {
      p_business_id: negocio.id,
      p_service_id: dados.servicoId,
      p_staff_id: staffId,
      p_start: dados.inicio,
      p_customer_name: dados.cliente.nome,
      p_customer_email: dados.cliente.email,
      p_customer_phone: dados.cliente.telefone,
    });

    if (!error && data) {
      // Fora do try: redirect() lança uma exceção de controle do Next.
      await gravarResumo({
        slug: dados.slug,
        bookingId: data.id,
        servicoId: dados.servicoId,
        staffId,
        inicio: dados.inicio,
        primeiroNome: dados.cliente.nome.split(/\s+/)[0] ?? dados.cliente.nome,
      });
      redirect(caminhoConfirmacao(dados.slug));
    }

    const hint = extrairHint(error);
    if (!ehConflitoDeHorario(hint)) {
      return { status: "erro", mensagem: mensagemErroReserva(hint) };
    }
    // slot_taken: o próximo candidato (se houver) é tentado no próximo passo do laço.
  }

  const slots = await getAvailability({
    businessId: negocio.id,
    serviceId: dados.servicoId,
    staffId: dados.profissional,
    date: dados.dia,
  });
  return { status: "slot_taken", mensagem: mensagemErroReserva("slot_taken"), slots };
}

async function gravarResumo(resumo: Parameters<typeof serializarConfirmacao>[0]) {
  const jar = await cookies();
  jar.set(NOME_COOKIE_CONFIRMACAO, serializarConfirmacao(resumo), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: caminhoConfirmacao(resumo.slug),
    maxAge: VALIDADE_CONFIRMACAO_SEGUNDOS,
  });
}
