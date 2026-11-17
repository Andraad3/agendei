import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Fixture,
  type Owner,
  type Sql,
  captureError,
  connectAdmin,
  connectApp,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
  withAnon,
  withOwner,
} from "./helpers";
import { trocarBannerDoNegocio } from "@/lib/fotos/persistencia";
import { chaveDaFotoDoNegocio, chaveDoBanner } from "@/lib/storage/chave";

// Banner de fundo (E4, db/migrations/0012_business_banner.sql). Os papéis e os checks decidem o que
// pode ser lido, trocado e gravado: o teste confere isso pelo banco, não pela aplicação.

const SQLSTATE_PERMISSAO = "42501";
const SQLSTATE_CHECK = "23514";
const SQLSTATE_HINT_FORA_DO_FORMATO = "P0001";
const MENSAGEM_CHAVE_FORA = "photo_key_forbidden";

describe("banner de fundo: papéis, formato e limpeza", () => {
  let admin: Sql;
  let pool: Sql;
  let donoA: Owner;
  let donoB: Owner;
  let fA: Fixture;
  let fB: Fixture;
  const businessIds: string[] = [];
  const userIds: string[] = [];
  const chavesCriadas: string[] = [];

  const bannerDo = async (id: string) =>
    (await admin<{ banner_key: string | null; banner_tint: string | null }[]>`
      select banner_key, banner_tint from public.businesses where id = ${id}::uuid`)[0];

  const jobDeLimpeza = async (chave: string) =>
    admin`select 1 from public.jobs where idempotency_key = ${`delete_object:${chave}`}`;

  /** Chave de banner nova, registrada para limpar os jobs no fim. */
  const novaChave = (businessId: string) => {
    const chave = chaveDoBanner(businessId);
    chavesCriadas.push(chave);
    return chave;
  };

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(4);
    donoA = await createOwner(admin, "banner-dono-a");
    donoB = await createOwner(admin, "banner-dono-b");
    fA = await createFixture(admin, donoA.id);
    fB = await createFixture(admin, donoB.id);
    businessIds.push(fA.businessId, fB.businessId);
    userIds.push(donoA.id, donoB.id);
  });

  afterAll(async () => {
    await deleteBusinesses(admin, businessIds);
    for (const id of userIds) await deleteOwner(admin, id);
    if (chavesCriadas.length > 0) {
      await admin`delete from public.jobs where idempotency_key = any(${chavesCriadas.map((k) => `delete_object:${k}`)}::text[])`;
    }
    await admin.end();
    await pool.end();
  });

  it("anon lê banner_key e banner_tint (página pública)", async () => {
    const chave = novaChave(fA.businessId);
    await admin`update public.businesses set banner_key = ${chave}, banner_tint = '#1a2b3c' where id = ${fA.businessId}::uuid`;

    const [linha] = await withAnon(
      (tx) => tx<{ banner_key: string; banner_tint: string }[]>`
        select banner_key, banner_tint from public.businesses where id = ${fA.businessId}::uuid`,
      pool,
    );
    expect(linha).toEqual({ banner_key: chave, banner_tint: "#1a2b3c" });
  });

  it("dono de A não altera o banner de B (a linha nem aparece para ele)", async () => {
    const antes = await bannerDo(fB.businessId);
    const linhas = await withOwner(
      donoA.id,
      (tx) => tx`update public.businesses set banner_key = ${chaveDoBanner(fB.businessId)}, banner_tint = '#000000' where id = ${fB.businessId}::uuid returning id`,
      pool,
    );
    expect(linhas).toHaveLength(0);
    expect(await bannerDo(fB.businessId)).toEqual(antes);
  });

  it("dono troca o banner do próprio negócio (key e cor juntas)", async () => {
    const chave = novaChave(fA.businessId);
    await withOwner(
      donoA.id,
      (tx) => tx`update public.businesses set banner_key = ${chave}, banner_tint = '#abcdef' where id = ${fA.businessId}::uuid`,
      pool,
    );
    expect(await bannerDo(fA.businessId)).toEqual({ banner_key: chave, banner_tint: "#abcdef" });
  });

  describe("check de formato e de dono", () => {
    it("recusa key fora do formato (extensão, pasta e caminho com ..)", async () => {
      const casos = [
        `negocios/${fA.businessId}/banner/${randomUUID()}.png`,
        `negocios/${fA.businessId}/banner/../../${randomUUID()}.webp`,
        `negocios/${fA.businessId}/fundo/${randomUUID()}.webp`,
        "meu-banner.webp",
      ];
      for (const chave of casos) {
        const erro = await captureError(
          admin`update public.businesses set banner_key = ${chave}, banner_tint = '#123456' where id = ${fA.businessId}::uuid`,
        );
        expect(erro?.code, chave).toBe(SQLSTATE_CHECK);
      }
    });

    it("recusa key de outro negócio (o check liga a key ao id da própria linha)", async () => {
      const erro = await captureError(
        admin`update public.businesses set banner_key = ${chaveDoBanner(fB.businessId)}, banner_tint = '#123456' where id = ${fA.businessId}::uuid`,
      );
      expect(erro?.code).toBe(SQLSTATE_CHECK);
    });

    it("recusa banner_key sem banner_tint", async () => {
      const erro = await captureError(
        admin`update public.businesses set banner_key = ${chaveDoBanner(fA.businessId)}, banner_tint = null where id = ${fA.businessId}::uuid`,
      );
      expect(erro?.code).toBe(SQLSTATE_CHECK);
    });

    it("recusa banner_tint sem banner_key", async () => {
      const erro = await captureError(
        admin`update public.businesses set banner_key = null, banner_tint = '#123456' where id = ${fA.businessId}::uuid`,
      );
      expect(erro?.code).toBe(SQLSTATE_CHECK);
    });

    it("recusa cor fora de #rrggbb minúsculo", async () => {
      for (const cor of ["#ABCDEF", "red", "#abc", "#abcdeg"]) {
        const erro = await captureError(
          admin`update public.businesses set banner_key = ${chaveDoBanner(fA.businessId)}, banner_tint = ${cor} where id = ${fA.businessId}::uuid`,
        );
        expect(erro?.code, cor).toBe(SQLSTATE_CHECK);
      }
    });

    it("recusa o banner de outro negócio pela função de fila (dono de A, key de B)", async () => {
      const erro = await captureError(
        withOwner(donoA.id, (tx) => tx`select app.enqueue_photo_delete(${chaveDoBanner(fB.businessId)}::text)`, pool),
      );
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
      expect(erro?.hint).toBe(MENSAGEM_CHAVE_FORA);
    });

    it("aceita a key de banner do próprio negócio na função de fila", async () => {
      const chave = novaChave(fA.businessId);
      await withOwner(donoA.id, (tx) => tx`select app.enqueue_photo_delete(${chave}::text)`, pool);
      expect(await jobDeLimpeza(chave)).toHaveLength(1);
    });

    it("recusa key de banner fora do formato na função de fila", async () => {
      const erro = await captureError(
        withOwner(donoA.id, (tx) => tx`select app.enqueue_photo_delete(${`negocios/${fA.businessId}/banner/x.webp`}::text)`, pool),
      );
      expect(erro?.code).toBe(SQLSTATE_HINT_FORA_DO_FORMATO);
    });
  });

  it("trocar o banner pela persistência enfileira a key antiga e grava a nova", async () => {
    const antiga = novaChave(fB.businessId);
    await admin`update public.businesses set banner_key = ${antiga}, banner_tint = '#111111' where id = ${fB.businessId}::uuid`;

    const nova = chaveDoBanner(fB.businessId);
    chavesCriadas.push(nova);
    expect(await trocarBannerDoNegocio(donoB.id, fB.businessId, { key: nova, tint: "#222222" }, pool)).toBe(true);
    expect(await bannerDo(fB.businessId)).toEqual({ banner_key: nova, banner_tint: "#222222" });
    expect(await jobDeLimpeza(antiga)).toHaveLength(1);
  });

  it("remover o banner pela persistência zera key e cor e enfileira a limpeza", async () => {
    const antiga = novaChave(fB.businessId);
    await admin`update public.businesses set banner_key = ${antiga}, banner_tint = '#333333' where id = ${fB.businessId}::uuid`;

    expect(await trocarBannerDoNegocio(donoB.id, fB.businessId, null, pool)).toBe(true);
    expect(await bannerDo(fB.businessId)).toEqual({ banner_key: null, banner_tint: null });
    expect(await jobDeLimpeza(antiga)).toHaveLength(1);
  });

  it("dono de A não troca o banner de B pela persistência (devolve false, nada muda)", async () => {
    const antes = await bannerDo(fB.businessId);
    expect(
      await trocarBannerDoNegocio(donoA.id, fB.businessId, { key: chaveDoBanner(fB.businessId), tint: "#444444" }, pool),
    ).toBe(false);
    expect(await bannerDo(fB.businessId)).toEqual(antes);
  });

  it("a foto de perfil continua aceita e separada do banner (chaves de pastas diferentes)", async () => {
    const perfil = chaveDaFotoDoNegocio(fA.businessId);
    await admin`update public.businesses set photo_key = ${perfil} where id = ${fA.businessId}::uuid`;
    const [linha] = await admin<{ photo_key: string; banner_key: string | null }[]>`
      select photo_key, banner_key from public.businesses where id = ${fA.businessId}::uuid`;
    expect(linha.photo_key).toBe(perfil);
    expect(linha.banner_key).not.toBe(perfil);
  });

  it("excluir o negócio enfileira a limpeza do banner (trigger novo, separado do de foto)", async () => {
    // Um dono tem um negócio só (índice único em owner_id): o temporário ganha dono próprio.
    const donoTemporario = await createOwner(admin, "banner-temporario");
    userIds.push(donoTemporario.id);
    const [temporario] = await admin<{ id: string }[]>`
      insert into public.businesses (owner_id, name, slug, timezone)
      values (${donoTemporario.id}::uuid, 'Negócio com banner', ${`banner-${randomUUID().slice(0, 8)}`}, 'America/Sao_Paulo')
      returning id`;
    const chave = novaChave(temporario.id);
    await admin`update public.businesses set banner_key = ${chave}, banner_tint = '#777777' where id = ${temporario.id}::uuid`;

    await admin`delete from public.businesses where id = ${temporario.id}::uuid`;
    expect(await jobDeLimpeza(chave)).toHaveLength(1);
  });
});
