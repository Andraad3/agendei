import { hash, verify } from "@node-rs/argon2";

/**
 * Senhas com argon2id (lib/auth). Parâmetros no mínimo recomendado pela OWASP
 * (m=19 MiB, t=2, p=1). Mudar estes valores não invalida hashes antigos: o formato
 * PHC guarda os parâmetros dentro do próprio hash.
 */
const OPCOES = {
  // Algorithm.Argon2id (= 2): o enum do pacote é `const enum`, que o isolatedModules não aceita.
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

/** Gera o hash de uma senha (formato PHC: `$argon2id$v=19$...`). */
export function hashPassword(senha: string): Promise<string> {
  return hash(senha, OPCOES);
}

/**
 * Confere uma senha com o hash guardado. Hash malformado ou erro do verificador devolve
 * `false` (nunca lança), para que a tela de login responda sempre a mesma mensagem.
 */
export async function verifyPassword(senha: string, hashGuardado: string): Promise<boolean> {
  try {
    return await verify(hashGuardado, senha);
  } catch {
    return false;
  }
}
