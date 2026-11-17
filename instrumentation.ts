/**
 * Roda uma vez quando o servidor sobe. Em produção, sem ANALYTICS_SECRET, o `throw` derruba o boot
 * (como os outros segredos): o app não sobe sem o segredo do analytics.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { obterSegredoDoAnalytics } = await import("@/lib/analytics/segredo");
  obterSegredoDoAnalytics();
}
