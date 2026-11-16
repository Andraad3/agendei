import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { ConfigArmazenamentoR2 } from "./config";
import { CACHE_CONTROL_FOTO, type Armazenamento } from "./tipos";

/** Só o que o driver usa do cliente S3: os testes injetam um falso, sem rede. */
export type ClienteS3 = Pick<S3Client, "send">;

/** Cliente real do R2: endpoint da conta, região `auto` e as credenciais do token de API. */
export function criarClienteR2(config: ConfigArmazenamentoR2): S3Client {
  return new S3Client({
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    region: "auto",
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

export function criarArmazenamentoR2(
  config: ConfigArmazenamentoR2,
  cliente: ClienteS3 = criarClienteR2(config),
): Armazenamento {
  return {
    driver: "r2",
    async put(key, body, contentType) {
      await cliente.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: CACHE_CONTROL_FOTO,
        }),
      );
    },
    async delete(key) {
      // O S3/R2 responde sucesso mesmo quando a key não existe: a exclusão é idempotente.
      await cliente.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    },
    publicUrl(key) {
      return `${config.publicUrl}/${key}`;
    },
  };
}
