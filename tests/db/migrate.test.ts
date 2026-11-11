import path from "node:path";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { type MigrationFile, loadMigrations, migrate } from "../../scripts/migrate";
import { ADMIN_URL } from "./helpers";

// Testes do migrador em um banco descartável (não toca no banco de dev).
const MIGRATIONS_DIR = path.join(process.cwd(), "db", "migrations");

function comBanco(url: string, nome: string): string {
  const u = new URL(url);
  u.pathname = `/${nome}`;
  return u.toString();
}

describe("migrador (scripts/migrate.ts)", () => {
  const nome = `agendei_migtest_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const url = comBanco(ADMIN_URL, nome);
  const reais = () => loadMigrations(MIGRATIONS_DIR);

  afterAll(async () => {
    const admin = postgres(comBanco(ADMIN_URL, "postgres"), { max: 1, onnotice: () => {} });
    await admin.unsafe(`drop database if exists "${nome}" with (force)`);
    await admin.end();
  });

  it("aplica tudo num banco novo; a segunda execução é no-op", async () => {
    const primeira = await migrate({ adminUrl: url, migrationsDir: MIGRATIONS_DIR });
    expect(primeira.applied.length).toBe((await reais()).length);
    expect(primeira.applied[0]).toBe("0001_base");

    const segunda = await migrate({ adminUrl: url, migrationsDir: MIGRATIONS_DIR });
    expect(segunda.applied).toEqual([]);
  });

  it("recusa quando o conteúdo de uma migration aplicada mudou", async () => {
    const arquivos: MigrationFile[] = (await reais()).map((f) =>
      f.version === "0002_rls_grants" ? { ...f, sql: `${f.sql}\n-- alterado`, checksum: "x" } : f,
    );
    await expect(migrate({ adminUrl: url, migrationsDir: MIGRATIONS_DIR, files: arquivos })).rejects.toThrow(
      /0002_rls_grants mudou depois de aplicada/,
    );
  });

  it("duas execuções ao mesmo tempo num banco novo: uma aplica, a outra espera e não duplica", async () => {
    const novo = `agendei_migtest_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const urlNova = comBanco(ADMIN_URL, novo);
    try {
      const [a, b] = await Promise.all([
        migrate({ adminUrl: urlNova, migrationsDir: MIGRATIONS_DIR }),
        migrate({ adminUrl: urlNova, migrationsDir: MIGRATIONS_DIR }),
      ]);
      expect(a.applied.length + b.applied.length).toBe((await reais()).length);
      const check = postgres(urlNova, { max: 1, onnotice: () => {} });
      const [{ n }] = await check<{ n: number }[]>`select count(*)::int as n from public.schema_migrations`;
      await check.end();
      expect(n).toBe((await reais()).length);
    } finally {
      const admin = postgres(comBanco(ADMIN_URL, "postgres"), { max: 1, onnotice: () => {} });
      await admin.unsafe(`drop database if exists "${novo}" with (force)`);
      await admin.end();
    }
  }, 60_000);
});
