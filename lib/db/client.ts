/**
 * Acesso ao Postgres (driver `postgres`). Não importa nada do Next: usado pelo app, pelo worker
 * e pelos testes.
 *
 * Modelo de papéis (docs/MIGRACAO-POSTGRES.md): a conexão é sempre de `agendei_app`, que não tem
 * privilégio nenhum sozinho. Cada operação roda numa transação que faz `SET LOCAL ROLE` para o
 * papel certo e, para o dono, define `app.user_id` (usado pelas policies via app.current_user_id()).
 *
 *   withAnon(fn)            página pública (agendei_anon)
 *   withOwner(userId, fn)   painel do dono (agendei_owner, RLS filtra pelo userId)
 *   withStaff(userId, fn)   painel do profissional (agendei_staff, RLS filtra pelo vínculo da conta)
 *   withWorker(fn)          fila de jobs e ações por token (agendei_worker)
 *
 * `set_config(..., true)` e `SET LOCAL` duram só até o fim da transação: a conexão volta ao pool
 * sem papel nem usuário.
 */
import postgres from "postgres";

export type Sql = postgres.Sql;
export type Tx = postgres.TransactionSql;
export type Papel = "agendei_anon" | "agendei_owner" | "agendei_staff" | "agendei_worker";

/** Padrão de dev (`pnpm db:reset` define a senha de agendei_app). Em produção, DATABASE_URL é obrigatório. */
export const DEFAULT_DATABASE_URL = "postgresql://agendei_app:agendei_app@127.0.0.1:5433/agendei";

export type CreateSqlOptions = {
  url?: string;
  /** Conexões no pool. Padrão: 10. */
  max?: number;
  /**
   * Papel definido na conexão (startup). Usado pelo worker e pelos testes que precisam de uma
   * sessão de papel fixo. O app não usa: troca de papel por transação (withAnon/withOwner/withWorker).
   */
  papel?: Papel;
};

/** Cria um pool novo (sem singleton). Testes que precisam de conexões separadas usam esta função. */
export function createSql(options: CreateSqlOptions = {}): Sql {
  const url = options.url ?? process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  return postgres(url, {
    max: options.max ?? 10,
    onnotice: () => {},
    ...(options.papel ? { connection: { role: options.papel } as Record<string, string> } : {}),
  });
}

// Singleton guardado em globalThis: o hot reload do Next não abre um pool novo a cada edição.
type ComSingleton = typeof globalThis & { __agendeiSql?: Sql };

/** Pool do app (DATABASE_URL). */
export function getSql(): Sql {
  const g = globalThis as ComSingleton;
  g.__agendeiSql ??= createSql();
  return g.__agendeiSql;
}

/** Callback de uma transação: pode devolver uma query do driver (PromiseLike) ou um valor. */
export type TxFn<T> = (tx: Tx) => PromiseLike<T> | T;

async function comPapel<T>(sql: Sql, papel: Papel, userId: string, fn: TxFn<T>): Promise<T> {
  return sql.begin(async (tx) => {
    // papel é uma constante do módulo (nunca vem de entrada do usuário).
    await tx.unsafe(`set local role ${papel}`);
    await tx`select set_config('app.user_id', ${userId}::text, true)`;
    return await fn(tx);
  }) as Promise<T>;
}

/** Página pública: papel agendei_anon, sem usuário. */
export function withAnon<T>(fn: TxFn<T>, sql: Sql = getSql()): Promise<T> {
  return comPapel(sql, "agendei_anon", "", fn);
}

/** Painel do dono: papel agendei_owner, com app.user_id = userId (a RLS filtra por ele). */
export function withOwner<T>(userId: string, fn: TxFn<T>, sql: Sql = getSql()): Promise<T> {
  return comPapel(sql, "agendei_owner", userId, fn);
}

/**
 * Painel do profissional: papel agendei_staff, com app.user_id = userId. A RLS (policies
 * `*_staff_*` de db/migrations/0009_staff_accounts.sql) só deixa ver e alterar o que é do
 * profissional ligado a essa conta. Não use withOwner/withWorker para dados do profissional.
 */
export function withStaff<T>(userId: string, fn: TxFn<T>, sql: Sql = getSql()): Promise<T> {
  return comPapel(sql, "agendei_staff", userId, fn);
}

/** Fila de jobs e operações do servidor depois de verificar o token: papel agendei_worker. */
export function withWorker<T>(fn: TxFn<T>, sql: Sql = getSql()): Promise<T> {
  return comPapel(sql, "agendei_worker", "", fn);
}

/**
 * Código de erro do banco para a camada de app: o `hint` estável das funções (ver
 * db/migrations/0003_booking.sql) ou `slot_taken` para violação da constraint de sobreposição.
 * Devolve `null` se o erro não tem hint (erro genérico ou de conexão).
 */
export function pgHint(err: unknown): string | null {
  if (typeof err !== "object" || err === null) return null;
  const e = err as { hint?: unknown; code?: unknown };
  if (typeof e.hint === "string" && e.hint.length > 0) return e.hint;
  if (e.code === "23P01") return "slot_taken";
  return null;
}

/** Código SQLSTATE do erro (ex.: 42501 = permissão negada), ou `null`. */
export function pgCode(err: unknown): string | null {
  if (typeof err !== "object" || err === null) return null;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}
