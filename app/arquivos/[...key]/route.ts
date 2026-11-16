import { connection } from "next/server";
import { chaveValida, obterArmazenamentoLocal, CACHE_CONTROL_FOTO } from "@/lib/storage";

/**
 * Serve as fotos do driver local (STORAGE_DRIVER=local). Com o driver R2 a rota não existe na
 * prática: responde 404. A key vem da URL, então é validada contra o formato gerado pelo servidor
 * antes de qualquer acesso ao disco. Sempre sai como WebP, nunca como o arquivo original.
 */
export async function GET(_request: Request, ctx: RouteContext<"/arquivos/[...key]">) {
  // Lê o disco e o ambiente no pedido, nunca no build.
  await connection();
  const { key } = await ctx.params;
  const chave = key.join("/");

  const armazenamento = obterArmazenamentoLocal();
  if (!armazenamento || !chaveValida(chave)) {
    return new Response("Não encontrado", { status: 404 });
  }

  const bytes = await armazenamento.ler(chave);
  if (!bytes) {
    return new Response("Não encontrado", { status: 404 });
  }
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": CACHE_CONTROL_FOTO,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
