import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { intervaloDaAgendaSchema, reservaDoProfissionalPorId, reservasDoProfissionalNoPeriodo } from "@/lib/profissional/agenda";

/**
 * Leitura das reservas do profissional logado (ressincronização e uma reserva só).
 *
 *   GET ?from=<ISO>&to=<ISO>  → AgendaBooking[] das reservas confirmadas do profissional na faixa
 *   GET ?id=<uuid>            → AgendaBookingWithStatus, ou 404 se a reserva não é dele
 *
 * Tudo roda em withStaff: a RLS devolve só as reservas do próprio profissional. Um id de colega
 * dá 404, exatamente como um id que não existe.
 */

const idSchema = z.uuid();

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "não autorizado" }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const id = params.get("id");

  if (id !== null) {
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) return NextResponse.json({ error: "id inválido" }, { status: 400 });
    const reserva = await reservaDoProfissionalPorId(user.userId, parsed.data);
    if (!reserva) return NextResponse.json({ error: "reserva não encontrada" }, { status: 404 });
    return NextResponse.json(reserva);
  }

  const parsed = intervaloDaAgendaSchema.safeParse({ from: params.get("from"), to: params.get("to") });
  if (!parsed.success) {
    return NextResponse.json({ error: "from e to são obrigatórios (ISO 8601, to > from, até 62 dias)" }, { status: 400 });
  }
  const reservas = await reservasDoProfissionalNoPeriodo(user.userId, parsed.data);
  return NextResponse.json(reservas);
}
