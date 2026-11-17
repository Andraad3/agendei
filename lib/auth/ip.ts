/**
 * IP do cliente, lido dos cabeçalhos do proxy (Caddy na frente do app, ver Caddyfile).
 *
 * O último valor de X-Forwarded-For é o que o proxy anotou (o primeiro pode ter sido digitado pelo
 * cliente). Sem cabeçalho, usa X-Real-IP e, por fim, um balde comum. Usado pelo limite de login
 * (app/login/limites.ts) e pelo endpoint de eventos: as duas leituras precisam ser iguais.
 */
export function ipDosCabecalhos(lerCabecalho: (nome: string) => string | null | undefined): string {
  const xff = lerCabecalho("x-forwarded-for")?.split(",").at(-1)?.trim();
  return xff || lerCabecalho("x-real-ip") || "desconhecido";
}
