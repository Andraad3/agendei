import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { withOwner } from "@/lib/db/client";
import { negocioDoDono } from "@/lib/realtime/agenda-queries";
import { getBookingHub } from "@/lib/realtime/booking-hub";

/**
 * Stream SSE da agenda do dono logado. Só mudanças do negócio dele chegam: o negócio sai da
 * sessão (withOwner), nunca de um parâmetro do cliente.
 *
 * Eventos:
 *   event: ready    → stream ativo (depois do LISTEN). Também chega ao reconectar: ressincronize.
 *   event: booking  → data: {"op":"INSERT"|"UPDATE"|"DELETE","id":"..."} (só ids; o cliente busca os dados)
 *   : ping          → comentário de heartbeat a cada 25 s, mantém proxies e conexões ociosas vivas.
 */

const HEARTBEAT_MS = 25_000;
const encoder = new TextEncoder();
const READY = "event: ready\ndata: {}\n\n";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "não autorizado" }, { status: 401 });

  const businessId = await withOwner(user.userId, (tx) => negocioDoDono(tx));
  if (!businessId) return NextResponse.json({ error: "negócio não encontrado" }, { status: 404 });

  const hub = getBookingHub();
  let cleanup: () => void = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (text: string) => {
        if (!closed) controller.enqueue(encoder.encode(text));
      };

      const unsubscribe = hub.subscribe(businessId, (event) => {
        if (event.kind === "resync") {
          send(READY);
        } else {
          send(`event: booking\ndata: ${JSON.stringify({ op: event.op, id: event.id })}\n\n`);
        }
      });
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

      // O ready só sai depois do LISTEN: antes disso, eventos poderiam se perder.
      void hub.ready().then(() => send(READY));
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
