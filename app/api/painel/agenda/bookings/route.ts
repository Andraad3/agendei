import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { withOwner } from "@/lib/db/client";
import { negocioDoDono, reservaPorId, reservasDaAgendaNoPeriodo } from "@/lib/realtime/agenda-queries";

/**
 * Leitura das reservas da agenda para o navegador (ressincronização e uma reserva só).
 *
 *   GET ?from=<ISO>&to=<ISO>  → AgendaBooking[] das reservas visíveis na agenda (confirmadas, concluídas, faltas) que sobrepõem [from, to)
 *   GET ?id=<uuid>            → AgendaBookingWithStatus (qualquer status) ou 404
 *
 * Sessão obrigatória (401). Tudo roda em withOwner: a RLS restringe ao negócio do dono.
 */

const DIA_MS = 24 * 60 * 60 * 1000;
/** Limite da janela de uma consulta: a agenda mostra um dia ou uma semana. */
const MAX_JANELA_MS = 62 * DIA_MS;

const intervaloSchema = z
  .object({ from: z.iso.datetime({ offset: true }), to: z.iso.datetime({ offset: true }) })
  .refine((r) => Date.parse(r.to) > Date.parse(r.from), { message: "to deve ser depois de from" })
  .refine((r) => Date.parse(r.to) - Date.parse(r.from) <= MAX_JANELA_MS, { message: "janela grande demais" });

const idSchema = z.uuid();

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "não autorizado" }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const id = params.get("id");

  if (id !== null) {
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) return NextResponse.json({ error: "id inválido" }, { status: 400 });
    const reserva = await withOwner(user.userId, async (tx) => {
      const businessId = await negocioDoDono(tx);
      return businessId ? reservaPorId(tx, businessId, parsed.data) : null;
    });
    if (!reserva) return NextResponse.json({ error: "reserva não encontrada" }, { status: 404 });
    return NextResponse.json(reserva);
  }

  const parsed = intervaloSchema.safeParse({ from: params.get("from"), to: params.get("to") });
  if (!parsed.success) {
    return NextResponse.json({ error: "from e to são obrigatórios (ISO 8601, to > from, até 62 dias)" }, { status: 400 });
  }

  const reservas = await withOwner(user.userId, async (tx) => {
    const businessId = await negocioDoDono(tx);
    return businessId ? reservasDaAgendaNoPeriodo(tx, businessId, parsed.data) : [];
  });
  return NextResponse.json(reservas);
}
