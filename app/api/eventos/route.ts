import { after, type NextRequest } from "next/server";
import { SESSION_COOKIE, hashToken, tokenValido } from "@/lib/auth/session";
import { ipDosCabecalhos } from "@/lib/auth/ip";
import { criarRateLimiter } from "@/lib/auth/rate-limit";
import { ehBot, ehPrefetch } from "@/lib/analytics/bot";
import { registrarEvento } from "@/lib/analytics/registro";
import { obterSegredoDoAnalytics } from "@/lib/analytics/segredo";
import { eventoSchema, LIMITE_CORPO_BYTES, type EventoRecebido } from "@/lib/validation/analytics";

/**
 * Coleta dos eventos do Desempenho (beacon do rastreador, sem cookie de rastreio).
 *
 * Sempre responde 204 sem corpo: não revela se o evento foi gravado, nem se o corpo era válido.
 * A gravação acontece depois da resposta (`after`). IP e user agent ficam só na memória desta
 * função, nunca em log nem no banco (ver lib/analytics/registro.ts).
 */
/** Limite por IP como camada extra: 120 requisições por minuto (a gravação ainda passa pelo teto do banco). */
const limitador = criarRateLimiter({ max: 120, janelaMs: 60_000 });

function semConteudo(): Response {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

async function lerCorpo(request: NextRequest): Promise<unknown | null> {
  const texto = await request.text();
  if (Buffer.byteLength(texto, "utf8") > LIMITE_CORPO_BYTES) return null;
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  const corpo = await lerCorpo(request);
  if (corpo === null) return semConteudo();

  const evento = eventoSchema.safeParse(corpo);
  if (!evento.success) return semConteudo();

  const userAgent = request.headers.get("user-agent") ?? "";
  if (ehBot(userAgent)) return semConteudo();
  if (
    ehPrefetch({
      secPurpose: request.headers.get("sec-purpose"),
      purpose: request.headers.get("purpose"),
      nextPrefetch: request.headers.get("next-router-prefetch"),
    })
  ) {
    return semConteudo();
  }

  const ip = ipDosCabecalhos((nome) => request.headers.get(nome));
  if (!limitador.tentar(ip).ok) return semConteudo();

  const token = request.cookies.get(SESSION_COOKIE.name)?.value;
  const idHashSessao = token && tokenValido(token) ? hashToken(token) : null;

  after(() => gravarEmSegundoPlano({ evento: evento.data, ip, userAgent, idHashSessao }));
  return semConteudo();
}

/** Roda depois da resposta. Falha é engolida: nada de IP, UA ou corpo no log. */
async function gravarEmSegundoPlano(entrada: {
  evento: EventoRecebido;
  ip: string;
  userAgent: string;
  idHashSessao: Buffer | null;
}): Promise<void> {
  try {
    await registrarEvento({
      evento: {
        slug: entrada.evento.slug,
        kind: entrada.evento.kind,
        serviceId: entrada.evento.serviceId,
        step: entrada.evento.step,
      },
      segredo: obterSegredoDoAnalytics(),
      ip: entrada.ip,
      userAgent: entrada.userAgent,
      idHashSessao: entrada.idHashSessao,
      agora: new Date(),
    });
  } catch {
    // Sem log de propósito: a mensagem poderia citar dados da requisição.
  }
}
