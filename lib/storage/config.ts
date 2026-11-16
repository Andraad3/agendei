/**
 * Configuração do armazenamento de fotos, lida e validada num só lugar. Sem import do Next.
 *
 *   STORAGE_DRIVER=local (padrão) ou r2.
 *   r2 exige as variáveis R2_*; faltando alguma, falha cedo com a lista do que falta.
 */
import { z } from "zod";

export const DIRETORIO_LOCAL_PADRAO = ".data/uploads";

const schemaEnv = z
  .object({
    STORAGE_DRIVER: z.enum(["local", "r2"]).default("local"),
    STORAGE_LOCAL_DIR: z.string().min(1).default(DIRETORIO_LOCAL_PADRAO),
    R2_ACCOUNT_ID: z.string().optional(),
    R2_ACCESS_KEY_ID: z.string().optional(),
    R2_SECRET_ACCESS_KEY: z.string().optional(),
    R2_BUCKET: z.string().optional(),
    R2_PUBLIC_URL: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.STORAGE_DRIVER !== "r2") return;
    const obrigatorias = [
      "R2_ACCOUNT_ID",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "R2_BUCKET",
      "R2_PUBLIC_URL",
    ] as const;
    for (const nome of obrigatorias) {
      if (!env[nome]) {
        ctx.addIssue({ code: "custom", path: [nome], message: `${nome} é obrigatória com STORAGE_DRIVER=r2` });
      }
    }
    if (env.R2_PUBLIC_URL && !z.url().safeParse(env.R2_PUBLIC_URL).success) {
      ctx.addIssue({ code: "custom", path: ["R2_PUBLIC_URL"], message: "R2_PUBLIC_URL precisa ser uma URL (https://...)" });
    }
  });

export type ConfigArmazenamentoLocal = { driver: "local"; dir: string };
export type ConfigArmazenamentoR2 = {
  driver: "r2";
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  /** Base pública sem barra final (domínio do bucket ou r2.dev). */
  publicUrl: string;
};
export type ConfigArmazenamento = ConfigArmazenamentoLocal | ConfigArmazenamentoR2;

export class ErroConfigArmazenamento extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroConfigArmazenamento";
  }
}

/** Lê o ambiente (valores vazios contam como ausentes) e devolve a configuração ou lança. */
export function lerConfigArmazenamento(env: Record<string, string | undefined> = process.env): ConfigArmazenamento {
  const limpo = Object.fromEntries(
    Object.entries(env).map(([chave, valor]) => [chave, valor?.trim() ? valor.trim() : undefined]),
  );
  const resultado = schemaEnv.safeParse(limpo);
  if (!resultado.success) {
    const linhas = resultado.error.issues.map((issue) => `- ${issue.message}`).join("\n");
    throw new ErroConfigArmazenamento(`Configuração de fotos inválida:\n${linhas}`);
  }
  const dados = resultado.data;
  if (dados.STORAGE_DRIVER === "local") {
    return { driver: "local", dir: dados.STORAGE_LOCAL_DIR };
  }
  return {
    driver: "r2",
    accountId: dados.R2_ACCOUNT_ID as string,
    accessKeyId: dados.R2_ACCESS_KEY_ID as string,
    secretAccessKey: dados.R2_SECRET_ACCESS_KEY as string,
    bucket: dados.R2_BUCKET as string,
    publicUrl: (dados.R2_PUBLIC_URL as string).replace(/\/+$/, ""),
  };
}
