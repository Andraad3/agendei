import { randomUUID } from "node:crypto";
import sharp from "sharp";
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
import {
  adicionarFotoAoServico,
  editarTextoAlternativo,
  listarFotosDoNegocio,
  moverFotoDoServico,
  removerFotoDoServico,
} from "@/lib/painel/fotos-servico";
import { excluirServico } from "@/lib/painel/servicos";
import { listarFotosDosServicos } from "@/lib/fotos/servicos-publicos";
import { chaveDaFotoDoProfissional, chaveDaFotoDoServico } from "@/lib/storage/chave";
import type { Armazenamento } from "@/lib/storage/tipos";

// Fotos dos serviços (E3, db/migrations/0011_service_photos.sql). Os papéis e as triggers decidem o
// que pode ser lido, gravado e limpo: o teste confere isso pelo banco, não pela aplicação.

const SQLSTATE_PERMISSAO = "42501";
const SQLSTATE_CHECK = "23514";
const HINT_LIMITE = "too_many_photos";
const HINT_CHAVE = "photo_key_forbidden";

/** Armazenamento em memória: registra o que foi gravado e apagado. */
function armazenamentoEmMemoria() {
  const gravados = new Set<string>();
  const apagados: string[] = [];
  const armazenamento: Armazenamento = {
    driver: "local",
    async put(key) {
      gravados.add(key);
    },
    async delete(key) {
      apagados.push(key);
      gravados.delete(key);
    },
    publicUrl: (key) => `/arquivos/${key}`,
  };
  return { armazenamento, gravados, apagados };
}

async function imagem() {
  const bytes = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#f97316" } }).webp().toBuffer();
  return { buffer: bytes, width: 40, height: 30 };
}

describe("fotos dos serviços: papéis, limite e limpeza", () => {
  let admin: Sql;
  let pool: Sql;
  let donoA: Owner;
  let donoB: Owner;
  let fA: Fixture;
  let fB: Fixture;
  let contaZe: { id: string };
  const businessIds: string[] = [];
  const userIds: string[] = [];
  const chavesCriadas: string[] = [];

  /**
   * Foto criada direto pelo admin (não passa pela aplicação): para montar o cenário dos testes.
   * Sem posição, usa a próxima livre do serviço (a unicidade de position não é cumprida pelo teste).
   */
  async function fotoAdmin(businessId: string, serviceId: string, position?: number, alt: string | null = null) {
    const key = chaveDaFotoDoServico(businessId, serviceId);
    chavesCriadas.push(key);
    const [linha] = await admin<{ id: string }[]>`
      insert into public.service_photos (business_id, service_id, key, position, width, height, alt)
      values (
        ${businessId}::uuid, ${serviceId}::uuid, ${key},
        coalesce(${position ?? null}::int,
          (select coalesce(max(position) + 1, 0) from public.service_photos where service_id = ${serviceId}::uuid)),
        800, 600, ${alt})
      returning id`;
    return { id: linha.id, key };
  }

  async function fotosDoServico(serviceId: string) {
    return admin<{ id: string; position: number; alt: string | null; key: string }[]>`
      select id, position, alt, key from public.service_photos
       where service_id = ${serviceId}::uuid order by position`;
  }

  async function jobsDeLimpeza(keys: string[]) {
    if (keys.length === 0) return [];
    return admin<{ idempotency_key: string }[]>`
      select idempotency_key from public.jobs
       where type = 'delete_object' and idempotency_key = any(${keys.map((k) => `delete_object:${k}`)}::text[])`;
  }

  beforeAll(async () => {
    admin = connectAdmin(4);
    pool = connectApp(6);
    donoA = await createOwner(admin, "servico-foto-dono-a");
    donoB = await createOwner(admin, "servico-foto-dono-b");
    fA = await createFixture(admin, donoA.id);
    fB = await createFixture(admin, donoB.id);
    businessIds.push(fA.businessId, fB.businessId);
    userIds.push(donoA.id, donoB.id);

    // Zé (de A) tem conta de profissional.
    const email = `ze-servico-${randomUUID().slice(0, 8)}@example.test`;
    const [conta] = await admin<{ id: string }[]>`
      insert into public.users (email, password_hash) values (${email}, 'hash-de-teste') returning id`;
    await admin`update public.staff set email = ${email}, user_id = ${conta.id}::uuid where id = ${fA.staffId}::uuid`;
    contaZe = { id: conta.id };
    userIds.push(conta.id);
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

  describe("leitura pública (anon)", () => {
    it("anon lê as fotos de serviço ativo, com as colunas da galeria", async () => {
      const foto = await fotoAdmin(fA.businessId, fA.serviceId, undefined, "Corte degradê");
      const linhas = await listarFotosDosServicos([fA.serviceId], pool);
      expect(linhas.map((l) => l.id)).toContain(foto.id);
      const achada = linhas.find((l) => l.id === foto.id)!;
      expect(achada).toMatchObject({ service_id: fA.serviceId, alt: "Corte degradê", width: 800, height: 600 });
      expect(Object.keys(achada).sort()).toEqual(["alt", "height", "id", "key", "position", "service_id", "width"]);
    });

    it("anon não lê as fotos de serviço inativo", async () => {
      await admin`update public.services set active = false where id = ${fA.service2Id}::uuid`;
      try {
        await fotoAdmin(fA.businessId, fA.service2Id, undefined);
        const linhas = await withAnon(
          (tx) => tx<{ id: string }[]>`select id from public.service_photos where service_id = ${fA.service2Id}::uuid`,
          pool,
        );
        expect(linhas).toHaveLength(0);
      } finally {
        await admin`update public.services set active = true where id = ${fA.service2Id}::uuid`;
      }
    });

    it("anon não lê business_id nem created_at (colunas fora do grant)", async () => {
      const erro = await captureError(
        withAnon((tx) => tx`select business_id from public.service_photos limit 1`, pool),
      );
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });
  });

  describe("isolamento entre donos", () => {
    it("dono A não insere foto no serviço do dono B", async () => {
      const erro = await captureError(
        withOwner(
          donoA.id,
          (tx) => tx`
            insert into public.service_photos (business_id, service_id, key, position, width, height)
            values (${fB.businessId}::uuid, ${fB.serviceId}::uuid, ${chaveDaFotoDoServico(fB.businessId, fB.serviceId)}, 0, 10, 10)`,
          pool,
        ),
      );
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("dono A não altera nem apaga a foto do dono B", async () => {
      const foto = await fotoAdmin(fB.businessId, fB.serviceId, undefined, "de B");

      const alterou = await withOwner(
        donoA.id,
        (tx) => tx`update public.service_photos set alt = 'invadido' where id = ${foto.id}::uuid returning id`,
        pool,
      );
      expect(alterou).toHaveLength(0);

      const apagou = await withOwner(
        donoA.id,
        (tx) => tx`delete from public.service_photos where id = ${foto.id}::uuid returning id`,
        pool,
      );
      expect(apagou).toHaveLength(0);

      const [depois] = await fotosDoServico(fB.serviceId);
      expect(depois.alt).toBe("de B");
    });

    it("dono A não lista as fotos do negócio B", async () => {
      const lista = await listarFotosDoNegocio(donoA.id, fB.businessId, pool);
      expect(lista).toHaveLength(0);
    });

    it("dono não troca a key nem o serviço de uma foto (grant só de alt e position)", async () => {
      const foto = await fotoAdmin(fA.businessId, fA.serviceId, undefined);
      const erro = await captureError(
        withOwner(donoA.id, (tx) => tx`update public.service_photos set key = key || '' where id = ${foto.id}::uuid`, pool),
      );
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });

    it("profissional lê as fotos do próprio negócio e nada de outro", async () => {
      const foto = await fotoAdmin(fA.businessId, fA.serviceId, undefined);
      const meu = await withStaff(
        contaZe.id,
        (tx) => tx<{ id: string }[]>`select id from public.service_photos where id = ${foto.id}::uuid`,
        pool,
      );
      expect(meu).toHaveLength(1);

      const dosOutros = await withStaff(
        contaZe.id,
        (tx) => tx<{ id: string }[]>`select id from public.service_photos where business_id = ${fB.businessId}::uuid`,
        pool,
      );
      expect(dosOutros).toHaveLength(0);
    });

    it("profissional não escreve foto de serviço", async () => {
      const erro = await captureError(
        withStaff(
          contaZe.id,
          (tx) => tx`
            insert into public.service_photos (business_id, service_id, key, position, width, height)
            values (${fA.businessId}::uuid, ${fA.serviceId}::uuid, ${chaveDaFotoDoServico(fA.businessId, fA.serviceId)}, 9, 10, 10)`,
          pool,
        ),
      );
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    });
  });

  describe("limite de 6 fotos por serviço", () => {
    it("a 7ª foto é recusada pelo banco (hint too_many_photos)", async () => {
      const f = await criarServicoVazio(admin, fA.businessId, "Limite direto");
      for (let posicao = 0; posicao < 6; posicao += 1) await fotoAdmin(fA.businessId, f, posicao);
      const erro = await captureError(fotoAdmin(fA.businessId, f, 6));
      expect(erro?.hint).toBe(HINT_LIMITE);
    });

    it("dois envios simultâneos com 5 fotos: só um passa, o outro recebe limite", async () => {
      const f = await criarServicoVazio(admin, fA.businessId, "Concorrencia");
      for (let posicao = 0; posicao < 5; posicao += 1) await fotoAdmin(fA.businessId, f, posicao);

      const memoria = armazenamentoEmMemoria();
      const img = await imagem();
      const [a, b] = await Promise.all([
        adicionarFotoAoServico({
          userId: donoA.id, businessId: fA.businessId, serviceId: f, imagem: img,
          armazenamento: memoria.armazenamento, sql: pool, registrar: () => {},
        }),
        adicionarFotoAoServico({
          userId: donoA.id, businessId: fA.businessId, serviceId: f, imagem: img,
          armazenamento: memoria.armazenamento, sql: pool, registrar: () => {},
        }),
      ]);

      const resultados = [a, b];
      expect(resultados.filter((r) => r.ok)).toHaveLength(1);
      expect(resultados.filter((r) => !r.ok && r.motivo === "limite")).toHaveLength(1);
      expect(await fotosDoServico(f)).toHaveLength(6);
      // A foto recusada não deixa arquivo órfão no armazenamento.
      expect(memoria.gravados.size).toBe(1);
    });

    it("adicionar pela aplicação, com o limite já cheio, apaga a key nova (sem órfã)", async () => {
      const f = await criarServicoVazio(admin, fA.businessId, "Cheio");
      for (let posicao = 0; posicao < 6; posicao += 1) await fotoAdmin(fA.businessId, f, posicao);
      const memoria = armazenamentoEmMemoria();

      const resultado = await adicionarFotoAoServico({
        userId: donoA.id, businessId: fA.businessId, serviceId: f, imagem: await imagem(),
        armazenamento: memoria.armazenamento, sql: pool, registrar: () => {},
      });

      expect(resultado).toEqual({ ok: false, motivo: "limite" });
      expect(memoria.apagados).toHaveLength(1);
      expect(memoria.gravados.size).toBe(0);
    });
  });

  describe("adicionar, reordenar, remover e texto alternativo", () => {
    it("adiciona ao final, com a próxima posição e a key do servidor", async () => {
      const f = await criarServicoVazio(admin, fA.businessId, "Adicionar");
      const memoria = armazenamentoEmMemoria();
      const img = await imagem();

      const primeira = await adicionarFotoAoServico({
        userId: donoA.id, businessId: fA.businessId, serviceId: f, imagem: img,
        armazenamento: memoria.armazenamento, sql: pool, registrar: () => {},
      });
      const segunda = await adicionarFotoAoServico({
        userId: donoA.id, businessId: fA.businessId, serviceId: f, imagem: img,
        armazenamento: memoria.armazenamento, sql: pool, registrar: () => {},
      });

      expect(primeira.ok && primeira.foto.position).toBe(0);
      expect(segunda.ok && segunda.foto.position).toBe(1);
      expect(segunda.ok && segunda.foto.key).toMatch(new RegExp(`^negocios/${fA.businessId}/servicos/${f}/`));
      chavesCriadas.push(...memoria.gravados);
    });

    it("serviço de outro dono não recebe foto (servico-nao-encontrado) e a key é apagada", async () => {
      const memoria = armazenamentoEmMemoria();
      const resultado = await adicionarFotoAoServico({
        userId: donoA.id, businessId: fB.businessId, serviceId: fB.serviceId, imagem: await imagem(),
        armazenamento: memoria.armazenamento, sql: pool, registrar: () => {},
      });
      expect(resultado).toEqual({ ok: false, motivo: "servico-nao-encontrado" });
      expect(memoria.apagados).toHaveLength(1);
      expect(memoria.gravados.size).toBe(0);
    });

    it("reordenar troca as posições numa transação (sem violar a unicidade)", async () => {
      const f = await criarServicoVazio(admin, fA.businessId, "Reordenar");
      const a = await fotoAdmin(fA.businessId, f, 0, "A");
      const b = await fotoAdmin(fA.businessId, f, 1, "B");
      const c = await fotoAdmin(fA.businessId, f, 2, "C");

      expect(await moverFotoDoServico(donoA.id, a.id, "proxima", pool)).toBe("movida");
      expect((await fotosDoServico(f)).map((x) => x.id)).toEqual([b.id, a.id, c.id]);
      expect((await fotosDoServico(f)).map((x) => x.position)).toEqual([0, 1, 2]);

      expect(await moverFotoDoServico(donoA.id, c.id, "anterior", pool)).toBe("movida");
      expect((await fotosDoServico(f)).map((x) => x.id)).toEqual([b.id, c.id, a.id]);
    });

    it("mover a primeira para trás (ou a última para frente) não muda nada", async () => {
      const f = await criarServicoVazio(admin, fA.businessId, "Pontas");
      const a = await fotoAdmin(fA.businessId, f, 0);
      const z = await fotoAdmin(fA.businessId, f, 1);
      expect(await moverFotoDoServico(donoA.id, a.id, "anterior", pool)).toBe("sem-vizinho");
      expect(await moverFotoDoServico(donoA.id, z.id, "proxima", pool)).toBe("sem-vizinho");
      expect((await fotosDoServico(f)).map((x) => x.id)).toEqual([a.id, z.id]);
    });

    it("dono de outro negócio não move a foto (nao-encontrada)", async () => {
      const f = await criarServicoVazio(admin, fB.businessId, "Alheio");
      const alheia = await fotoAdmin(fB.businessId, f, 0);
      expect(await moverFotoDoServico(donoA.id, alheia.id, "proxima", pool)).toBe("nao-encontrada");
    });

    it("remover apaga a linha e fecha o buraco nas posições seguintes", async () => {
      const f = await criarServicoVazio(admin, fA.businessId, "Remover");
      const a = await fotoAdmin(fA.businessId, f, 0);
      const b = await fotoAdmin(fA.businessId, f, 1);
      const c = await fotoAdmin(fA.businessId, f, 2);

      expect(await removerFotoDoServico(donoA.id, b.id, pool)).toBe(true);
      const restantes = await fotosDoServico(f);
      expect(restantes.map((x) => x.id)).toEqual([a.id, c.id]);
      expect(restantes.map((x) => x.position)).toEqual([0, 1]);
    });

    it("remover foto de outro dono devolve false e não apaga", async () => {
      const alheia = await fotoAdmin(fB.businessId, fB.serviceId, undefined);
      expect(await removerFotoDoServico(donoA.id, alheia.id, pool)).toBe(false);
      expect(await fotosDoServico(fB.serviceId)).toEqual(expect.arrayContaining([expect.objectContaining({ id: alheia.id })]));
    });

    it("texto alternativo: grava, limpa vazio para null e recusa mais de 120 caracteres", async () => {
      const foto = await fotoAdmin(fA.businessId, fA.serviceId, undefined);
      expect(await editarTextoAlternativo(donoA.id, foto.id, "  Corte com degradê  ", pool)).toBe(true);
      expect((await fotosDoServico(fA.serviceId)).find((x) => x.id === foto.id)?.alt).toBe("Corte com degradê");

      expect(await editarTextoAlternativo(donoA.id, foto.id, "   ", pool)).toBe(true);
      expect((await fotosDoServico(fA.serviceId)).find((x) => x.id === foto.id)?.alt).toBeNull();

      const erro = await captureError(
        withOwner(donoA.id, (tx) => tx`update public.service_photos set alt = ${"x".repeat(121)} where id = ${foto.id}::uuid`, pool),
      );
      expect(erro?.code).toBe(SQLSTATE_CHECK);
    });

    it("formato da key é checado no banco (chave de outro serviço ou pasta errada recusada)", async () => {
      const erro = await captureError(
        admin`
          insert into public.service_photos (business_id, service_id, key, position, width, height)
          values (${fA.businessId}::uuid, ${fA.serviceId}::uuid,
                  ${chaveDaFotoDoProfissional(fA.businessId, fA.staffId)}, 7, 10, 10)`,
      );
      expect(erro?.code).toBe(SQLSTATE_CHECK);
    });
  });

  describe("limpeza do armazenamento (jobs delete_object)", () => {
    it("remover a foto enfileira a limpeza da key", async () => {
      const f = await criarServicoVazio(admin, fA.businessId, "Limpar uma");
      const foto = await fotoAdmin(fA.businessId, f, 0);
      await removerFotoDoServico(donoA.id, foto.id, pool);
      expect(await jobsDeLimpeza([foto.key])).toHaveLength(1);
    });

    it("excluir o serviço enfileira a limpeza de todas as fotos dele", async () => {
      const f = await criarServicoVazio(admin, fA.businessId, "Excluir serviço");
      const fotos = [await fotoAdmin(fA.businessId, f, 0), await fotoAdmin(fA.businessId, f, 1), await fotoAdmin(fA.businessId, f, 2)];

      expect(await excluirServico(donoA.id, f, pool)).toBe(true);
      expect(await jobsDeLimpeza(fotos.map((x) => x.key))).toHaveLength(3);
    });

    it("excluir o negócio (cascade) enfileira a limpeza das fotos de todos os serviços", async () => {
      const donoC = await createOwner(admin, "servico-foto-dono-c");
      const fC = await createFixture(admin, donoC.id);
      const fotos = [
        await fotoAdmin(fC.businessId, fC.serviceId, undefined),
        await fotoAdmin(fC.businessId, fC.service2Id, undefined),
      ];

      await deleteBusinesses(admin, [fC.businessId]);
      await deleteOwner(admin, donoC.id);
      expect(await jobsDeLimpeza(fotos.map((x) => x.key))).toHaveLength(2);
    });
  });

  describe("app.enqueue_photo_delete só aceita keys do próprio negócio (E3, endurecida)", () => {
    it("dono enfileira key do próprio negócio", async () => {
      const key = chaveDaFotoDoProfissional(fA.businessId, fA.staff2Id);
      chavesCriadas.push(key);
      await withOwner(donoA.id, (tx) => tx`select app.enqueue_photo_delete(${key}::text)`, pool);
      expect(await jobsDeLimpeza([key])).toHaveLength(1);
    });

    it("dono recusa key de outro negócio (hint photo_key_forbidden)", async () => {
      const chaveAlheia = chaveDaFotoDoProfissional(fB.businessId, fB.staffId);
      const erro = await captureError(
        withOwner(donoA.id, (tx) => tx`select app.enqueue_photo_delete(${chaveAlheia}::text)`, pool),
      );
      expect(erro?.hint).toBe(HINT_CHAVE);
      expect(await jobsDeLimpeza([chaveAlheia])).toHaveLength(0);
    });

    it("dono recusa caminho com .. dentro do próprio negócio", async () => {
      const malicioso = `negocios/${fA.businessId}/servicos/../../../../etc/${randomUUID()}.webp`;
      const erro = await captureError(
        withOwner(donoA.id, (tx) => tx`select app.enqueue_photo_delete(${malicioso}::text)`, pool),
      );
      expect(erro?.hint).toBe(HINT_CHAVE);
    });

    it("profissional enfileira a própria pasta e recusa a de colega (hint photo_key_forbidden)", async () => {
      const minha = chaveDaFotoDoProfissional(fA.businessId, fA.staffId);
      chavesCriadas.push(minha);
      await withStaff(contaZe.id, (tx) => tx`select app.enqueue_photo_delete(${minha}::text)`, pool);
      expect(await jobsDeLimpeza([minha])).toHaveLength(1);

      const doColega = chaveDaFotoDoProfissional(fA.businessId, fA.staff2Id);
      const erro = await captureError(
        withStaff(contaZe.id, (tx) => tx`select app.enqueue_photo_delete(${doColega}::text)`, pool),
      );
      expect(erro?.hint).toBe(HINT_CHAVE);
    });

    it("profissional não enfileira key de serviço (pasta do negócio)", async () => {
      const deServico = chaveDaFotoDoServico(fA.businessId, fA.serviceId);
      const erro = await captureError(
        withStaff(contaZe.id, (tx) => tx`select app.enqueue_photo_delete(${deServico}::text)`, pool),
      );
      expect(erro?.hint).toBe(HINT_CHAVE);
    });
  });
});

/** Serviço novo e vazio no negócio (para um cenário sem fotos de outros testes). */
async function criarServicoVazio(admin: Sql, businessId: string, nome: string): Promise<string> {
  const [linha] = await admin<{ id: string }[]>`
    insert into public.services (business_id, name, duration_minutes, price_cents)
    values (${businessId}::uuid, ${nome}, 30, 1000) returning id`;
  return linha.id;
}
