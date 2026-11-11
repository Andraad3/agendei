/**
 * Migrador do Postgres (fase P0 da migração do Supabase). Ver docs/MIGRACAO-POSTGRES.md.
 *
 *   pnpm db:migrate              aplica as migrations pendentes de db/migrations/
 *   pnpm db:reset                SÓ DEV: derruba o banco, recria, migra e roda db/seed.sql
 *   pnpm db:seed                 roda db/seed.sql (demo) no banco atual
 *
 * Conexão: DATABASE_ADMIN_URL (padrão: postgres/postgres em 127.0.0.1:5433/agendei). É a única
 * conexão com privilégio de superusuário; o app usa DATABASE_URL (agendei_app).
 *
 * Regras:
 *   * cria o banco se não existir (conecta ao banco `postgres` para isso);
 *   * pg_advisory_lock: dois migradores ao mesmo tempo esperam um pelo outro;
 *   * cada arquivo pendente roda numa transação, junto do registro em schema_migrations;
 *   * recusa se o checksum de uma migration já aplicada mudou (crie uma nova migration);
 *   * no fim, se APP_DB_PASSWORD estiver definida, define a senha de agendei_app.
 *     Em --reset, sem APP_DB_PASSWORD, usa `agendei_app` (dev).
 */
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

const DEFAULT_ADMIN_URL = "postgresql://postgres:postgres@127.0.0.1:5433/agendei";
const DEV_APP_PASSWORD = "agendei_app";
const LOCK_KEY = "agendei:migrate";

export type MigrationFile = { version: string; sql: string; checksum: string };

function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

export async function loadMigrations(dir: string): Promise<MigrationFile[]> {
  const entries = (await readdir(dir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  const files: MigrationFile[] = [];
  for (const entry of entries) {
    const sql = await readFile(path.join(dir, entry), "utf8");
    files.push({
      version: entry.replace(/\.sql$/, ""),
      sql,
      checksum: createHash("sha256").update(sql).digest("hex"),
    });
  }
  return files;
}

async function ensureDatabase(adminUrl: string, database: string, reset: boolean, log: Logger) {
  const maintenance = postgres(withDatabase(adminUrl, "postgres"), { max: 1, onnotice: () => {} });
  try {
    if (reset) {
      await maintenance.unsafe(`drop database if exists ${quoteIdent(database)} with (force)`);
      log(`banco ${database} removido (--reset)`);
    }
    const existing = await maintenance`select 1 from pg_database where datname = ${database}`;
    if (existing.length === 0) {
      try {
        await maintenance.unsafe(`create database ${quoteIdent(database)}`);
        log(`banco ${database} criado`);
      } catch (err) {
        // Outro migrador criou o banco entre o select e o create (ex.: dois containers subindo juntos).
        const code = (err as { code?: unknown }).code;
        if (code !== "42P04" && code !== "23505") throw err;
      }
    }
  } finally {
    await maintenance.end();
  }
}

type Logger = (msg: string) => void;

export async function migrate(options: {
  adminUrl: string;
  /** Pasta com os .sql (padrão de produção). Ignorada se `files` vier preenchido. */
  migrationsDir: string;
  /** Lista de migrations já lidas (testes). */
  files?: MigrationFile[];
  reset?: boolean;
  seedFile?: string;
  appPassword?: string;
  log?: Logger;
}): Promise<{ applied: string[] }> {
  const log = options.log ?? (() => {});
  const database = new URL(options.adminUrl).pathname.slice(1);
  if (!database) throw new Error("DATABASE_ADMIN_URL sem nome de banco");

  await ensureDatabase(options.adminUrl, database, options.reset ?? false, log);

  const sql = postgres(options.adminUrl, { max: 1, onnotice: () => {} });
  const applied: string[] = [];
  try {
    // Uma conexão só: o advisory lock de sessão vale para todas as transações abaixo.
    await sql`select pg_advisory_lock(hashtext(${LOCK_KEY}))`;
    try {
      await sql`
        create table if not exists public.schema_migrations (
          version text primary key,
          checksum text not null,
          applied_at timestamptz not null default now()
        )`;

      const files = options.files ?? (await loadMigrations(options.migrationsDir));
      const done = await sql<{ version: string; checksum: string }[]>`
        select version, checksum from public.schema_migrations`;
      const doneMap = new Map(done.map((r) => [r.version, r.checksum]));

      for (const [version, checksum] of doneMap) {
        const file = files.find((f) => f.version === version);
        if (!file) {
          throw new Error(`migration ${version} já foi aplicada, mas o arquivo sumiu de db/migrations/`);
        }
        if (file.checksum !== checksum) {
          throw new Error(
            `migration ${version} mudou depois de aplicada (checksum diferente). ` +
              "Não edite migrations aplicadas: crie uma nova em db/migrations/.",
          );
        }
      }

      for (const file of files.filter((f) => !doneMap.has(f.version))) {
        await sql.begin(async (tx) => {
          await tx.unsafe(file.sql).simple();
          await tx`
            insert into public.schema_migrations (version, checksum)
            values (${file.version}, ${file.checksum})`;
        });
        applied.push(file.version);
        log(`aplicada ${file.version}`);
      }
      if (applied.length === 0) log("nenhuma migration pendente");

      if (options.seedFile) {
        const seed = await readFile(options.seedFile, "utf8");
        await sql.begin(async (tx) => {
          await tx.unsafe(seed).simple();
        });
        log(`seed aplicado (${path.basename(options.seedFile)})`);
      }

      if (options.appPassword) {
        const [{ stmt }] = await sql<{ stmt: string }[]>`
          select format('alter role agendei_app password %L', ${options.appPassword}::text) as stmt`;
        await sql.unsafe(stmt);
        log("senha de agendei_app definida");
      }
    } finally {
      await sql`select pg_advisory_unlock(hashtext(${LOCK_KEY}))`;
    }
  } finally {
    await sql.end();
  }
  return { applied };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const reset = args.has("--reset");
  const seed = args.has("--seed");

  if (reset && process.env.NODE_ENV === "production") {
    throw new Error("--reset não roda em produção");
  }

  const root = process.cwd();
  const result = await migrate({
    adminUrl: process.env.DATABASE_ADMIN_URL ?? DEFAULT_ADMIN_URL,
    migrationsDir: path.join(root, "db", "migrations"),
    reset,
    seedFile: seed ? path.join(root, "db", "seed.sql") : undefined,
    appPassword: process.env.APP_DB_PASSWORD || (reset ? DEV_APP_PASSWORD : undefined),
    log: (msg) => console.log(`[migrate] ${msg}`),
  });
  console.log(`[migrate] pronto (${result.applied.length} aplicada(s))`);
}

// Roda só como script (`tsx scripts/migrate.ts` ou o bundle dist/migrate.mjs), não ao ser importado pelos testes.
// O bundle tem outro nome de arquivo: por isso o prefixo, e não o nome exato.
const executado = process.argv[1] ? path.basename(process.argv[1]) : "";
if (executado.startsWith("migrate")) {
  main().catch((err) => {
    console.error("[migrate] falha:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
