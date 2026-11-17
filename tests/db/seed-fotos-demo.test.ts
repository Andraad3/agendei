import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedBannerDemo, seedFotosDemo } from "../../scripts/seed-demo";
import { criarArmazenamentoLocal } from "@/lib/storage/local";
import { connectAdmin, createFixture, createOwner, deleteBusinesses, deleteOwner, type Fixture, type Owner, type Sql } from "./helpers";

// Seed de fotos de demonstração (E3): idempotente e sem baixar nada. Usa o armazenamento local num
// diretório temporário, e o banco de teste (superusuário, como o seed de produção).

describe("seedFotosDemo (E3)", () => {
  let admin: Sql;
  let dono: Owner;
  let f: Fixture;
  let diretorio: string;

  beforeAll(async () => {
    admin = connectAdmin(2);
    dono = await createOwner(admin, "seed-fotos");
    f = await createFixture(admin, dono.id);
    diretorio = await mkdtemp(join(tmpdir(), "agendei-seed-fotos-"));
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [f.businessId]);
    await deleteOwner(admin, dono.id);
    await rm(diretorio, { recursive: true, force: true });
    await admin.end();
  });

  it("cria fotos para os serviços Corte e Barba e grava os arquivos", async () => {
    const armazenamento = criarArmazenamentoLocal(diretorio);
    const primeira = await seedFotosDemo(admin, f.businessId, armazenamento);
    expect(primeira).toEqual({ criadas: 4, jaTinham: 0 });

    const linhas = await admin<{ key: string; position: number; width: number; height: number; alt: string }[]>`
      select key, position, width, height, alt from public.service_photos
       where business_id = ${f.businessId}::uuid order by service_id, position`;
    expect(linhas).toHaveLength(4);
    for (const linha of linhas) {
      expect(linha.key).toMatch(/\.webp$/);
      expect(linha.width).toBeGreaterThan(0);
      expect(linha.alt).toMatch(/^Exemplo: /);
      await expect(stat(join(diretorio, linha.key))).resolves.toBeDefined();
    }
    // Uma retrato e uma paisagem por serviço: a proporção fica (o layout reserva o espaço certo).
    expect(linhas.some((l) => l.height > l.width)).toBe(true);
    expect(linhas.some((l) => l.width > l.height)).toBe(true);
  });

  it("rodar de novo não duplica: serviços que já têm foto são pulados", async () => {
    const armazenamento = criarArmazenamentoLocal(diretorio);
    expect(await seedFotosDemo(admin, f.businessId, armazenamento)).toEqual({ criadas: 0, jaTinham: 2 });
    const [{ total }] = await admin<{ total: number }[]>`
      select count(*)::int as total from public.service_photos where business_id = ${f.businessId}::uuid`;
    expect(total).toBe(4);
  });
});

describe("seedBannerDemo (E4)", () => {
  let admin: Sql;
  let dono: Owner;
  let f: Fixture;
  let diretorio: string;

  beforeAll(async () => {
    admin = connectAdmin(2);
    dono = await createOwner(admin, "seed-banner");
    f = await createFixture(admin, dono.id);
    diretorio = await mkdtemp(join(tmpdir(), "agendei-seed-banner-"));
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [f.businessId]);
    await deleteOwner(admin, dono.id);
    await rm(diretorio, { recursive: true, force: true });
    await admin.end();
  });

  it("cria o banner, grava o arquivo e a cor média (formato #rrggbb)", async () => {
    const armazenamento = criarArmazenamentoLocal(diretorio);
    expect(await seedBannerDemo(admin, f.businessId, armazenamento)).toEqual({ criado: true });

    const [linha] = await admin<{ banner_key: string; banner_tint: string }[]>`
      select banner_key, banner_tint from public.businesses where id = ${f.businessId}::uuid`;
    expect(linha.banner_key).toMatch(new RegExp(`^negocios/${f.businessId}/banner/.+\\.webp$`));
    expect(linha.banner_tint).toMatch(/^#[0-9a-f]{6}$/);
    await expect(stat(join(diretorio, linha.banner_key))).resolves.toBeDefined();
  });

  it("rodar de novo não cria outro banner", async () => {
    const armazenamento = criarArmazenamentoLocal(diretorio);
    expect(await seedBannerDemo(admin, f.businessId, armazenamento)).toEqual({ criado: false });
  });
});
