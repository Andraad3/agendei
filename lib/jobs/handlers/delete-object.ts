import { chaveValida } from "@/lib/storage/chave";
import type { Armazenamento } from "@/lib/storage/tipos";
import type { JobHandler } from "@/lib/jobs/worker";

/**
 * Apaga um arquivo do armazenamento (foto trocada, removida ou de um negócio/profissional
 * excluído). Idempotente: o driver trata "não existe" como sucesso, então reexecutar o job não
 * falha. A key vem do banco, mas é conferida de novo antes de tocar no armazenamento.
 */
export function createDeleteObjectHandler({ storage }: { storage: Pick<Armazenamento, "delete"> }): JobHandler {
  return async (job) => {
    const key = job.payload.key;
    if (typeof key !== "string" || !chaveValida(key)) {
      throw new Error("payload de delete_object inválido");
    }
    await storage.delete(key);
  };
}
