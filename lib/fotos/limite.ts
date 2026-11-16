import { criarRateLimiter } from "@/lib/auth/rate-limit";

/** Envios de foto por conta: 20 a cada 10 minutos (limite por processo, ver lib/auth/rate-limit.ts). */
export const limiteDeEnvioDeFoto = criarRateLimiter({ max: 20, janelaMs: 10 * 60 * 1000 });

export const MENSAGEM_LIMITE_DE_ENVIO = "Muitos envios em pouco tempo. Espere alguns minutos e tente de novo.";
