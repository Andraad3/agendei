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
  withStaff,
} from "./helpers";
import { trocarFotoDoNegocio, trocarFotoDoProfissional, trocarMinhaFoto } from "@/lib/fotos/persistencia";
import { chaveDaFotoDoNegocio, chaveDaFotoDoProfissional } from "@/lib/storage/chave";

// Fotos de perfil (E2, db/migrations/0010_profile_photos.sql). Os papéis decidem o que pode ser
// lido e trocado: o teste confere isso pelo banco, não pela aplicação.

const SQLSTATE_PERMISSAO = "42501";
const SQLSTATE_CHECK = "23514";

describe("fotos de perfil: papéis e formato", () => {
  let admin: Sql;
  let pool: Sql;
  let donoA: Owner;
  let donoB: Owner;
  let fA: Fixture;
  let fB: Fixture;
  let contaZe: { id: string; email: string };
  const businessIds: string[] = [];
  const userIds: string[] = [];
  const chavesCriadas: string[] = [];

  const fotoDoNegocio = async (id: string) =>
    (await admin<{ photo_key: string | null }[]>`select photo_key from public.businesses where id = ${id}::uuid`)[0]
      .photo_key;
  const fotoDoStaff = async (id: string) =>
    (await admin<{ photo_key: string | null }[]>`select photo_key from public.staff where id = ${id}::uuid`)[0].photo_key;

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(4);
    donoA = await createOwner(admin, "foto-dono-a");
    donoB = await createOwner(admin, "foto-dono-b");
    fA = await createFixture(admin, donoA.id);
    fB = await createFixture(admin, donoB.id);
    businessIds.push(fA.businessId, fB.businessId);
    userIds.push(donoA.id, donoB.id);

    // Zé (de A) tem conta de profissional.
    const email = `ze-foto-${randomUUID().slice(0, 8)}@example.test`;
    const [conta] = await admin<{ id: string }[]>`
      insert into public.users (email, password_hash) values (${email}, 'hash-de-teste') returning id`;
    await admin`update public.staff set email = ${email}, user_id = ${conta.id}::uuid where id = ${fA.staffId}::uuid`;
    contaZe = { id: conta.id, email };
    userIds.push(conta.id);
  });

  afterAll(async () => {
    await deleteBusinesses(admin, businessIds);
    for (const id of userIds) await deleteOwner(admin, id);
    // Os jobs de teste têm chaves aleatórias: limpa os que este arquivo criou.
    if (chavesCriadas.length > 0) {
      await admin`delete from public.jobs where idempotency_key = any(${chavesCriadas.map((k) => `delete_object:${k}`)}::text[])`;
    }
    await admin.end();
    await pool.end();
  });

  it("anon lê photo_key do negócio e dos profissionais (página pública)", async () => {
    const chave = chaveDaFotoDoNegocio(fA.businessId);
    await admin`update public.businesses set photo_key = ${chave} where id = ${fA.businessId}::uuid`;
    const chaveStaff = chaveDaFotoDoProfissional(fA.businessId, fA.staffId);
    await admin`update public.staff set photo_key = ${chaveStaff} where id = ${fA.staffId}::uuid`;

    const [negocio] = await withAnon(
      (tx) => tx<{ photo_key: string }[]>`select photo_key from public.businesses where id = ${fA.businessId}::uuid`,
      pool,
    );
    const [profissional] = await withAnon(
      (tx) => tx<{ photo_key: string }[]>`select photo_key from public.staff where id = ${fA.staffId}::uuid`,
      pool,
    );
    expect(negocio.photo_key).toBe(chave);
    expect(profissional.photo_key).toBe(chaveStaff);
  });

  it("profissional altera a própria foto", async () => {
    const chave = chaveDaFotoDoProfissional(fA.businessId, fA.staffId);
    await withStaff(
      contaZe.id,
      (tx) => tx`update public.staff set photo_key = ${chave} where id = app.current_staff_id()`,
      pool,
    );
    expect(await fotoDoStaff(fA.staffId)).toBe(chave);
  });

  it("profissional não altera a foto do colega (a linha nem aparece para ele)", async () => {
    const antes = await fotoDoStaff(fA.staff2Id);
    const linhas = await withStaff(
      contaZe.id,
      (tx) => tx`update public.staff set photo_key = ${chaveDaFotoDoProfissional(fA.businessId, fA.staff2Id)} where id = ${fA.staff2Id}::uuid returning id`,
      pool,
    );
    expect(linhas).toHaveLength(0);
    expect(await fotoDoStaff(fA.staff2Id)).toBe(antes);
  });

  it("profissional não lê a foto do colega", async () => {
    const linhas = await withStaff(
      contaZe.id,
      (tx) => tx`select photo_key from public.staff where id = ${fA.staff2Id}::uuid`,
      pool,
    );
    expect(linhas).toHaveLength(0);
  });

  it("profissional não altera a foto do negócio (sem grant de update em businesses)", async () => {
    const erro = await captureError(
      withStaff(
        contaZe.id,
        (tx) => tx`update public.businesses set photo_key = ${chaveDaFotoDoNegocio(fA.businessId)} where id = ${fA.businessId}::uuid`,
        pool,
      ),
    );
    expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
  });

  it("dono de A não altera a foto do negócio de B", async () => {
    const antes = await fotoDoNegocio(fB.businessId);
    const linhas = await withOwner(
      donoA.id,
      (tx) => tx`update public.businesses set photo_key = ${chaveDaFotoDoNegocio(fB.businessId)} where id = ${fB.businessId}::uuid returning id`,
      pool,
    );
    expect(linhas).toHaveLength(0);
    expect(await fotoDoNegocio(fB.businessId)).toBe(antes);
  });

  it("dono de A não altera a foto de profissional do negócio de B", async () => {
    const antes = await fotoDoStaff(fB.staffId);
    const linhas = await withOwner(
      donoA.id,
      (tx) => tx`update public.staff set photo_key = ${chaveDaFotoDoProfissional(fB.businessId, fB.staffId)} where id = ${fB.staffId}::uuid returning id`,
      pool,
    );
    expect(linhas).toHaveLength(0);
    expect(await fotoDoStaff(fB.staffId)).toBe(antes);
  });

  it("dono troca a foto do próprio negócio e de um profissional seu (persistência)", async () => {
    const novaNegocio = chaveDaFotoDoNegocio(fA.businessId);
    expect(await trocarFotoDoNegocio(donoA.id, fA.businessId, novaNegocio, pool)).toBe(true);
    expect(await fotoDoNegocio(fA.businessId)).toBe(novaNegocio);

    const novaStaff = chaveDaFotoDoProfissional(fA.businessId, fA.staff2Id);
    expect(await trocarFotoDoProfissional(donoA.id, fA.staff2Id, novaStaff, pool)).toBe(true);
    expect(await fotoDoStaff(fA.staff2Id)).toBe(novaStaff);
  });

  it("dono de A não troca foto de profissional de B pela persistência (devolve false)", async () => {
    const antes = await fotoDoStaff(fB.staff2Id);
    expect(
      await trocarFotoDoProfissional(donoA.id, fB.staff2Id, chaveDaFotoDoProfissional(fB.businessId, fB.staff2Id), pool),
    ).toBe(false);
    expect(await fotoDoStaff(fB.staff2Id)).toBe(antes);
  });

  it("troca pelo profissional (persistência) só mexe na própria linha", async () => {
    const nova = chaveDaFotoDoProfissional(fA.businessId, fA.staffId);
    expect(await trocarMinhaFoto(contaZe.id, nova, pool)).toBe(true);
    expect(await fotoDoStaff(fA.staffId)).toBe(nova);
  });

  it("a troca enfileira delete_object com a key antiga (na mesma transação)", async () => {
    const antiga = chaveDaFotoDoNegocio(fB.businessId);
    await admin`update public.businesses set photo_key = ${antiga} where id = ${fB.businessId}::uuid`;
    chavesCriadas.push(antiga);

    // Dono de B troca a foto: a antiga vira job.
    expect(await trocarFotoDoNegocio(donoB.id, fB.businessId, chaveDaFotoDoNegocio(fB.businessId), pool)).toBe(true);
    const jobs = await admin<{ type: string; payload: { key: string } }[]>`
      select type, payload from public.jobs where idempotency_key = ${`delete_object:${antiga}`}`;
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ type: "delete_object", payload: { key: antiga } });
  });

  it("remover a foto (key null) enfileira a limpeza e zera photo_key", async () => {
    const antiga = chaveDaFotoDoProfissional(fB.businessId, fB.staffId);
    await admin`update public.staff set photo_key = ${antiga} where id = ${fB.staffId}::uuid`;
    chavesCriadas.push(antiga);

    expect(await trocarFotoDoProfissional(donoB.id, fB.staffId, null, pool)).toBe(true);
    expect(await fotoDoStaff(fB.staffId)).toBeNull();
    const jobs = await admin`select 1 from public.jobs where idempotency_key = ${`delete_object:${antiga}`}`;
    expect(jobs).toHaveLength(1);
  });

  it("excluir o profissional enfileira a limpeza da foto (trigger)", async () => {
    const [novo] = await admin<{ id: string }[]>`
      insert into public.staff (business_id, name, email, photo_key)
      values (${fB.businessId}::uuid, 'Excluível', null, ${chaveDaFotoDoProfissional(fB.businessId, fB.staffId)})
      returning id`;
    const chave = chaveDaFotoDoProfissional(fB.businessId, novo.id);
    await admin`update public.staff set photo_key = ${chave} where id = ${novo.id}::uuid`;
    chavesCriadas.push(chave);

    await admin`delete from public.staff where id = ${novo.id}::uuid`;
    const jobs = await admin`select 1 from public.jobs where idempotency_key = ${`delete_object:${chave}`}`;
    expect(jobs).toHaveLength(1);
  });

  describe("check de formato", () => {
    const casosInvalidos = (): [string, string][] => [
      ["extensão png", `negocios/${fA.businessId}/perfil/${randomUUID()}.png`],
      ["caminho com ..", `negocios/${fA.businessId}/perfil/../../${randomUUID()}.webp`],
      ["texto livre do cliente", "minha-foto.webp"],
      ["pasta de outro formato", `fotos/${fA.businessId}/perfil/${randomUUID()}.webp`],
    ];

    it("recusa keys fora do formato no negócio", async () => {
      for (const [, chave] of casosInvalidos()) {
        const erro = await captureError(
          withOwner(donoA.id, (tx) => tx`update public.businesses set photo_key = ${chave} where id = ${fA.businessId}::uuid`, pool),
        );
        expect(erro?.code, chave).toBe(SQLSTATE_CHECK);
      }
    });

    it("recusa uma key de negócio no campo do profissional (e o contrário)", async () => {
      const erro = await captureError(
        withOwner(
          donoA.id,
          (tx) => tx`update public.staff set photo_key = ${chaveDaFotoDoNegocio(fA.businessId)} where id = ${fA.staffId}::uuid`,
          pool,
        ),
      );
      expect(erro?.code).toBe(SQLSTATE_CHECK);
    });

    it("aceita as keys que o servidor gera (regex do banco = regex da aplicação)", async () => {
      await expect(
        admin`update public.businesses set photo_key = ${chaveDaFotoDoNegocio(fA.businessId)} where id = ${fA.businessId}::uuid`,
      ).resolves.toBeDefined();
      await expect(
        admin`update public.staff set photo_key = ${chaveDaFotoDoProfissional(fA.businessId, fA.staffId)} where id = ${fA.staffId}::uuid`,
      ).resolves.toBeDefined();
    });
  });
});
