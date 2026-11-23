import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedAvataresDemo, seedBannerDemo, seedDemo, seedFotosDemo, seedLogoDemo, type RelatorioSeed } from "../../scripts/seed-demo";
import { criarArmazenamentoLocal } from "@/lib/storage/local";
import { connectAdmin, deleteBusinesses, deleteOwner, randomSlug, type Sql } from "./helpers";

// Imagens da demonstração (logo, equipe, capas e banner): idempotentes e sem baixar nada. Usa um
// negócio criado pelo próprio seed (com os nomes da demo), o armazenamento local num diretório
// temporário, e o banco de teste (superusuário, como o seed de produção).

const SENHA = `demo-${crypto.randomUUID()}`;

describe("imagens da demonstração", () => {
  let admin: Sql;
  let relatorio: RelatorioSeed;
  let diretorio: string;

  beforeAll(async () => {
    admin = connectAdmin(2);
    const email = `demo-img-${crypto.randomUUID().slice(0, 8)}@example.test`;
    relatorio = await seedDemo(admin, { email, senha: SENHA, slug: randomSlug("demo-img") });
    diretorio = await mkdtemp(join(tmpdir(), "agendei-seed-imagens-"));
  });

  afterAll(async () => {
    if (relatorio) await deleteBusinesses(admin, [relatorio.negocioId]);
    if (relatorio) await deleteOwner(admin, relatorio.donoId);
    await rm(diretorio, { recursive: true, force: true });
    await admin.end();
  });

  describe("seedFotosDemo (capas dos serviços)", () => {
    it("cria uma capa por serviço, grava o arquivo e usa texto alternativo real", async () => {
      const armazenamento = criarArmazenamentoLocal(diretorio);
      const primeira = await seedFotosDemo(admin, relatorio.negocioId, armazenamento);
      expect(primeira).toEqual({ criadas: 4, jaTinham: 0 });

      const linhas = await admin<{ key: string; position: number; width: number; height: number; alt: string }[]>`
        select key, position, width, height, alt from public.service_photos
         where business_id = ${relatorio.negocioId}::uuid order by service_id, position`;
      expect(linhas).toHaveLength(4);
      for (const linha of linhas) {
        expect(linha.key).toMatch(/\.webp$/);
        expect(linha.position).toBe(0);
        // Arte de 1200×900: a galeria mantém a proporção e não amplia.
        expect(linha.width).toBe(1200);
        expect(linha.height).toBe(900);
        expect(linha.alt).not.toMatch(/exemplo|placeholder/i);
        await expect(stat(join(diretorio, linha.key))).resolves.toBeDefined();
      }
    });

    it("rodar de novo não duplica: serviços que já têm capa são pulados", async () => {
      const armazenamento = criarArmazenamentoLocal(diretorio);
      expect(await seedFotosDemo(admin, relatorio.negocioId, armazenamento)).toEqual({ criadas: 0, jaTinham: 4 });
      const [{ total }] = await admin<{ total: number }[]>`
        select count(*)::int as total from public.service_photos where business_id = ${relatorio.negocioId}::uuid`;
      expect(total).toBe(4);
    });

    it("troca as capas da demo antiga (texto alternativo \"Exemplo: ...\") pelas novas", async () => {
      const armazenamento = criarArmazenamentoLocal(diretorio);
      // Simula a demo antiga: uma capa com o texto de exemplo, e as outras sumiram.
      await admin`delete from public.service_photos where business_id = ${relatorio.negocioId}::uuid`;
      const [servico] = await admin<{ id: string }[]>`
        select id from public.services where business_id = ${relatorio.negocioId}::uuid and name = 'Corte e barba'`;
      await admin`
        insert into public.service_photos (business_id, service_id, key, alt, position, width, height)
        values (${relatorio.negocioId}::uuid, ${servico.id}::uuid,
                ${`negocios/${relatorio.negocioId}/servicos/${servico.id}/${crypto.randomUUID()}.webp`},
                'Exemplo: Corte e barba (foto 1)', 0, 1600, 1200)`;

      const refeito = await seedFotosDemo(admin, relatorio.negocioId, armazenamento);
      expect(refeito).toEqual({ criadas: 4, jaTinham: 0 });
      const [{ exemplos }] = await admin<{ exemplos: number }[]>`
        select count(*)::int as exemplos from public.service_photos
         where business_id = ${relatorio.negocioId}::uuid and alt like 'Exemplo%'`;
      expect(exemplos).toBe(0);
    });
  });

  describe("logo, foto da equipe e banner", () => {
    it("grava a logo do negócio e a foto de cada profissional, uma vez só", async () => {
      const armazenamento = criarArmazenamentoLocal(diretorio);
      expect(await seedLogoDemo(admin, relatorio.negocioId, armazenamento)).toEqual({ criado: true });
      expect(await seedLogoDemo(admin, relatorio.negocioId, armazenamento)).toEqual({ criado: false });

      expect(await seedAvataresDemo(admin, relatorio.negocioId, armazenamento)).toEqual({ criados: 3 });
      expect(await seedAvataresDemo(admin, relatorio.negocioId, armazenamento)).toEqual({ criados: 0 });

      const [negocio] = await admin<{ photo_key: string }[]>`
        select photo_key from public.businesses where id = ${relatorio.negocioId}::uuid`;
      expect(negocio.photo_key).toMatch(new RegExp(`^negocios/${relatorio.negocioId}/perfil/.+\\.webp$`));
      await expect(stat(join(diretorio, negocio.photo_key))).resolves.toBeDefined();

      const equipe = await admin<{ photo_key: string | null }[]>`
        select photo_key from public.staff where business_id = ${relatorio.negocioId}::uuid and active`;
      expect(equipe).toHaveLength(3);
      for (const profissional of equipe) {
        expect(profissional.photo_key).toMatch(/\/profissionais\/.+\.webp$/);
      }
    });

    it("grava o banner com a cor média (formato #rrggbb), e rodar de novo não cria outro", async () => {
      const armazenamento = criarArmazenamentoLocal(diretorio);
      expect(await seedBannerDemo(admin, relatorio.negocioId, armazenamento)).toEqual({ criado: true });

      const [linha] = await admin<{ banner_key: string; banner_tint: string }[]>`
        select banner_key, banner_tint from public.businesses where id = ${relatorio.negocioId}::uuid`;
      expect(linha.banner_key).toMatch(new RegExp(`^negocios/${relatorio.negocioId}/banner/.+\\.webp$`));
      expect(linha.banner_tint).toMatch(/^#[0-9a-f]{6}$/);
      await expect(stat(join(diretorio, linha.banner_key))).resolves.toBeDefined();

      expect(await seedBannerDemo(admin, relatorio.negocioId, armazenamento)).toEqual({ criado: false });
    });
  });
});
