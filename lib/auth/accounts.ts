import { withAnon, pgHint, type Sql } from "@/lib/db/client";
import { hashPassword, verifyPassword } from "./password";

/** Hash fixo usado quando o e-mail não existe, para o login gastar o mesmo tempo nos dois casos. */
let hashFalso: Promise<string> | null = null;
function obterHashFalso(): Promise<string> {
  hashFalso ??= hashPassword("senha-inexistente-para-tempo-constante");
  return hashFalso;
}

/** E-mail já cadastrado. */
export class EmailJaCadastrado extends Error {
  constructor() {
    super("Este e-mail já tem uma conta.");
    this.name = "EmailJaCadastrado";
  }
}

/** Cria a conta (e-mail normalizado, senha com argon2id). Lança EmailJaCadastrado se o e-mail existe. */
export async function criarConta(
  email: string,
  senha: string,
  sql?: Sql,
): Promise<{ id: string }> {
  const senhaHash = await hashPassword(senha);
  try {
    const [linha] = await withAnon(
      (tx) => tx<{ id: string }[]>`select app.create_user(${email}::text, ${senhaHash}::text) as id`,
      sql,
    );
    return { id: linha.id };
  } catch (err) {
    if (pgHint(err) === "email_taken") throw new EmailJaCadastrado();
    throw err;
  }
}

/**
 * Confere e-mail e senha. Devolve o usuário, ou `null` se o e-mail não existe ou a senha está
 * errada (a mesma resposta nos dois casos).
 */
export async function autenticar(
  email: string,
  senha: string,
  sql?: Sql,
): Promise<{ id: string; email: string } | null> {
  const rows = await withAnon(
    (tx) => tx<{ id: string; password_hash: string }[]>`
      select id, password_hash from app.get_user_for_login(${email}::text)`,
    sql,
  );
  const linha = rows[0];
  if (!linha) {
    await verifyPassword(senha, await obterHashFalso());
    return null;
  }
  const ok = await verifyPassword(senha, linha.password_hash);
  return ok ? { id: linha.id, email } : null;
}
