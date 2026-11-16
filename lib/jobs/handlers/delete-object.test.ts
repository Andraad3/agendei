import { randomUUID } from "node:crypto";
import { rm, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { criarArmazenamentoLocal } from "@/lib/storage/local";
import type { JobRow } from "@/lib/jobs/worker";
import { createDeleteObjectHandler } from "./delete-object";

const KEY = `negocios/11111111-2222-4333-8444-555555555555/perfil/${"00000000-0000-4000-8000-000000000001"}.webp`;
const dirs: string[] = [];

function diretorioDeTeste(): string {
  const dir = join(process.cwd(), ".data", `teste-delete-${randomUUID()}`);
  dirs.push(dir);
  return dir;
}

function job(payload: Record<string, unknown>): JobRow {
  return {
    id: randomUUID(),
    type: "delete_object",
    payload,
    idempotency_key: `delete_object:${String(payload.key)}`,
    attempts: 1,
    max_attempts: 8,
    run_at: new Date(),
  };
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("job delete_object", () => {
  it("apaga o arquivo da key do payload", async () => {
    const dir = diretorioDeTeste();
    const armazenamento = criarArmazenamentoLocal(dir);
    await armazenamento.put(KEY, Buffer.from("foto"), "image/webp");

    await createDeleteObjectHandler({ storage: armazenamento })(job({ key: KEY }));

    expect(await armazenamento.ler(KEY)).toBeNull();
  });

  it("é idempotente: apagar uma key que já não existe é sucesso (job reexecutado)", async () => {
    const armazenamento = criarArmazenamentoLocal(diretorioDeTeste());
    const handler = createDeleteObjectHandler({ storage: armazenamento });

    await expect(handler(job({ key: KEY }))).resolves.toBeUndefined();
    await expect(handler(job({ key: KEY }))).resolves.toBeUndefined();
  });

  it("não toca no armazenamento com payload inválido (path traversal no payload)", async () => {
    const dir = diretorioDeTeste();
    const armazenamento = criarArmazenamentoLocal(dir);
    const fora = join(dir, "..", "fora.webp");
    await mkdir(dir, { recursive: true });
    await writeFile(fora, "não apagar");

    const handler = createDeleteObjectHandler({ storage: armazenamento });
    await expect(handler(job({ key: "../fora.webp" }))).rejects.toThrow("payload de delete_object inválido");
    await expect(handler(job({}))).rejects.toThrow("payload de delete_object inválido");
    await rm(fora, { force: true });
  });

  it("chama o delete do armazenamento com a key certa (cliente falso)", async () => {
    const chamadas: string[] = [];
    const handler = createDeleteObjectHandler({
      storage: { delete: async (key: string) => void chamadas.push(key) },
    });
    await handler(job({ key: KEY }));
    expect(chamadas).toEqual([KEY]);
  });
});
