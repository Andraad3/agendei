import { cookies } from "next/headers";
import { connection } from "next/server";
import { lerConfirmacao, NOME_COOKIE_CONFIRMACAO } from "@/components/booking/confirmacao";
import { buscarNegocioPorSlug } from "../../_lib/consultas";
import { detalhesDaConfirmacao, icsDaConfirmacao } from "../../_lib/confirmacao";

/** Baixa o .ics da reserva recém-feita (lido do cookie de confirmação, não da URL). */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const [jar, negocio] = await Promise.all([cookies(), buscarNegocioPorSlug(slug)]);
  const resumo = lerConfirmacao(jar.get(NOME_COOKIE_CONFIRMACAO)?.value, slug);
  if (!negocio || !resumo) return new Response("Reserva não encontrada.", { status: 404 });

  const ics = icsDaConfirmacao(negocio, resumo, await detalhesDaConfirmacao(negocio, resumo));
  if (!ics) return new Response("Reserva sem horário válido.", { status: 404 });

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="reserva-${resumo.bookingId.slice(0, 8)}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
