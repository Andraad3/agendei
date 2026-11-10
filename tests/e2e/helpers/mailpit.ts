/**
 * Mailpit (SMTP local do Supabase): pega o magic link do e-mail de um destinatário.
 * API: GET /api/v1/messages (mais recentes primeiro) e GET /api/v1/message/{ID}.
 */

const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type MailpitMessageSummary = {
  ID: string;
  Created: string;
  Subject: string;
  To: { Address: string; Name: string }[];
};

type MailpitMessage = {
  ID: string;
  Subject: string;
  Text: string;
  HTML: string;
};

export type MailpitOptions = {
  /** Quanto esperar o e-mail chegar. */
  timeoutMs?: number;
  /** Intervalo entre as consultas. */
  intervalMs?: number;
};

async function listarMensagens(): Promise<MailpitMessageSummary[]> {
  const res = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=100`);
  if (!res.ok) throw new Error(`Mailpit respondeu ${res.status} ao listar mensagens`);
  const body = (await res.json()) as { messages?: MailpitMessageSummary[] };
  return body.messages ?? [];
}

async function lerMensagem(id: string): Promise<MailpitMessage> {
  const res = await fetch(`${MAILPIT_URL}/api/v1/message/${id}`);
  if (!res.ok) throw new Error(`Mailpit respondeu ${res.status} ao ler a mensagem ${id}`);
  return (await res.json()) as MailpitMessage;
}

/** Remove entidades HTML comuns de um link copiado do corpo HTML (`&amp;` -> `&`). */
function decodificarEntidades(texto: string) {
  return texto.replace(/&amp;/g, "&").replace(/&#x3D;/gi, "=").replace(/&#61;/g, "=");
}

/** Procura o link de acesso (verify do Supabase) no corpo do e-mail. */
export function extrairLinkMagico(mensagem: MailpitMessage): string | null {
  const corpos = [mensagem.Text ?? "", decodificarEntidades(mensagem.HTML ?? "")];
  for (const corpo of corpos) {
    const achados = corpo.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
    const link = achados.map((l) => l.replace(/[.,;)]+$/, "")).find((l) => l.includes("/auth/v1/verify"));
    if (link) return link;
  }
  return null;
}

/**
 * Espera o e-mail de magic link chegar para `destinatario` e devolve o link.
 * Faz polling até `timeoutMs`; falha com a lista de destinatários vistos para facilitar o diagnóstico.
 */
export async function esperarLinkMagico(destinatario: string, opcoes: MailpitOptions = {}): Promise<string> {
  const timeoutMs = opcoes.timeoutMs ?? 30_000;
  const intervaloMs = opcoes.intervalMs ?? 500;
  const alvo = destinatario.toLowerCase();
  const inicio = Date.now();
  let vistos: string[] = [];

  while (Date.now() - inicio < timeoutMs) {
    const mensagens = await listarMensagens();
    vistos = mensagens.flatMap((m) => m.To.map((t) => t.Address.toLowerCase()));
    // Mensagens vêm da mais nova para a mais antiga: a primeira do destinatário é a última enviada.
    const doDestinatario = mensagens.find((m) => m.To.some((t) => t.Address.toLowerCase() === alvo));
    if (doDestinatario) {
      const link = extrairLinkMagico(await lerMensagem(doDestinatario.ID));
      if (link) return link;
    }
    await new Promise((r) => setTimeout(r, intervaloMs));
  }

  throw new Error(
    `Magic link para ${destinatario} não chegou no Mailpit em ${timeoutMs} ms. ` +
      `Destinatários vistos: ${[...new Set(vistos)].join(", ") || "(nenhum)"}`,
  );
}
