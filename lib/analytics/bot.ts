/**
 * Filtro de bots e de pré-visualização para o Desempenho. Função pura.
 *
 * Um user agent vazio já é suspeito, então conta como bot. A lista cobre crawlers, rastreadores de
 * link (WhatsApp, Facebook, Telegram), pré-visualizações de e-mail e navegadores headless. Não é uma
 * defesa completa: só tira o ruído óbvio. O limite por IP e o teto por visitante seguram o resto.
 */

const PADROES_DE_BOT = [
  /bot/i,
  /crawl/i,
  /spider/i,
  /slurp/i,
  /preview/i,
  /headless/i,
  /facebookexternalhit/i,
  /facebot/i,
  /whatsapp/i,
  /telegram/i,
  /linkedinbot/i,
  /embedly/i,
  /skype/i,
  /slack-imgproxy/i,
  /discord/i,
  /pinterest/i,
  /lighthouse/i,
  /pingdom/i,
  /uptime/i,
  /curl\//i,
  /wget/i,
  /python-requests/i,
  /python-urllib/i,
  /go-http-client/i,
  /node-fetch/i,
  /axios/i,
  /java\//i,
  /okhttp/i,
];

export function ehBot(userAgent: string | null | undefined): boolean {
  if (userAgent === null || userAgent === undefined) return true;
  const texto = userAgent.trim();
  if (texto.length === 0) return true;
  return PADROES_DE_BOT.some((padrao) => padrao.test(texto));
}

/**
 * Prefetch e prerender do navegador: não é visita de pessoa. Confere `Sec-Purpose`,
 * `Purpose` e o cabeçalho que o próprio Next manda no prefetch de navegação.
 */
export function ehPrefetch(cabecalhos: { secPurpose?: string | null; purpose?: string | null; nextPrefetch?: string | null }): boolean {
  const valores = [cabecalhos.secPurpose, cabecalhos.purpose, cabecalhos.nextPrefetch];
  return valores.some((valor) => typeof valor === "string" && /prefetch|prerender/i.test(valor));
}
