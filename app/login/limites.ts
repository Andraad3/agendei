import "server-only";
import { headers } from "next/headers";
import { criarRateLimiter } from "@/lib/auth/rate-limit";
import { ipDosCabecalhos } from "@/lib/auth/ip";

/**
 * Limite de tentativas de login e cadastro: 10 em 15 minutos, por IP e por e-mail.
 * Em memória do processo (ver lib/auth/rate-limit.ts): suficiente para o container único.
 */
const limitador = criarRateLimiter({ max: 10, janelaMs: 15 * 60_000 });

/** IP do cliente (ver lib/auth/ip.ts). */
async function ipDoCliente(): Promise<string> {
  const cabecalhos = await headers();
  return ipDosCabecalhos((nome) => cabecalhos.get(nome));
}

/**
 * Conta uma tentativa de `acao` (login ou cadastro) para o IP e o e-mail.
 * Devolve a mensagem para o usuário se algum limite estourou, ou null se a tentativa pode seguir.
 */
export async function verificarLimite(acao: "login" | "cadastro", email: string): Promise<string | null> {
  const ip = await ipDoCliente();
  const porIp = limitador.tentar(`${acao}:ip:${ip}`);
  const porEmail = limitador.tentar(`${acao}:email:${email}`);
  const bloqueio = !porIp.ok ? porIp : !porEmail.ok ? porEmail : null;
  if (!bloqueio) return null;
  const minutos = Math.max(1, Math.ceil(bloqueio.tentarEmMs / 60_000));
  return `Muitas tentativas. Tente de novo em ${minutos} min.`;
}

/** Login bem-sucedido zera o contador do e-mail (o do IP segue valendo). */
export function zerarLimiteDoEmail(email: string): void {
  limitador.limpar(`login:email:${email}`);
}
