import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { intervaloDaAgendaSchema, reservaDoProfissionalPorId, reservasDoProfissionalNoPeriodo } from "@/lib/profissional/agenda";
import { buscarVinculoDoProfissional } from "@/lib/profissional/vinculo";
import { deveEnviarEvento } from "@/lib/profissional/visibilidade";
import { getBookingHub, type HubEvent } from "@/lib/realtime/booking-hub";

/**
 * Stream SSE da agenda do profissional logado. Espelha /api/painel/agenda/stream, com duas
 * diferenças de segurança:
 *
 *   * cada mudança é conferida com withStaff: a RLS só devolve reservas do próprio profissional.
 *     Reserva de colega não gera evento (ver lib/profissional/visibilidade.ts);
 *   * o stream guarda os ids da faixa que o navegador mostra (`from`/`to`, a mesma faixa da
 *     agenda) e só manda remoção para esses ids.
 *
 * Eventos: `ready` (LISTEN ativo ou ressincronização), `booking` ({op, id}) e `: ping`.
 */

const HEARTBEAT_MS = 25_000;
const encoder = new TextEncoder();
const READY = "event: ready\ndata: {}\n\n";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "não autorizado" }, { status: 401 });

  const vinculo = await buscarVinculoDoProfissional(user.userId);
  if (!vinculo) return NextResponse.json({ error: "profissional não encontrado" }, { status: 404 });

  const params = request.nextUrl.searchParams;
  const faixa = intervaloDaAgendaSchema.safeParse({ from: params.get("from"), to: params.get("to") });
  if (!faixa.success) return NextResponse.json({ error: "from e to são obrigatórios" }, { status: 400 });

  const hub = getBookingHub();
  const userId = user.userId;
  let cleanup: () => void = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (text: string) => {
        if (!closed) controller.enqueue(encoder.encode(text));
      };
      const conhecidas = new Set<string>();

      /** Recarrega os ids que o navegador deve ter (a faixa atual, só reservas confirmadas). */
      const semear = async () => {
        conhecidas.clear();
        const reservas = await reservasDoProfissionalNoPeriodo(userId, faixa.data);
        for (const reserva of reservas) conhecidas.add(reserva.id);
      };

      const tratar = async (evento: HubEvent) => {
        if (closed) return;
        if (evento.kind === "resync") {
          await semear();
          send(READY);
          return;
        }
        const reserva = evento.op === "DELETE" ? null : await reservaDoProfissionalPorId(userId, evento.id);
        if (deveEnviarEvento(evento.op, evento.id, reserva, conhecidas)) {
          send(`event: booking\ndata: ${JSON.stringify({ op: evento.op, id: evento.id })}\n\n`);
        }
      };

      // Fila: a semeadura e cada evento rodam em ordem (um não ultrapassa o outro).
      let fila: Promise<void> = semear().catch((err: unknown) => {
        console.error("[profissional-stream] falha ao carregar a faixa", err);
      });
      const enfileirar = (evento: HubEvent) => {
        fila = fila
          .then(() => tratar(evento))
          .catch((err: unknown) => {
            console.error("[profissional-stream] falha ao tratar evento", err);
          });
      };

      const unsubscribe = hub.subscribe(vinculo.businessId, enfileirar);
      const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Já fechado pelo runtime: nada a fazer.
        }
      };
      request.signal.addEventListener("abort", cleanup, { once: true });
      if (request.signal.aborted) cleanup();

      // O ready só sai depois do LISTEN e da semeadura: antes disso, eventos poderiam se perder.
      void hub.ready().then(() => fila).then(() => send(READY));
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
