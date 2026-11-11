import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarConta, EmailJaCadastrado, autenticar } from "@/lib/auth/accounts";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession, getSessionUser, hashToken, tokenValido } from "@/lib/auth/session";
import { captureError, type Sql, connectAdmin, connectApp, withAnon, withWorker } from "./helpers";

describe("autenticação própria (banco)", () => {
  let admin: Sql;
  let pool: Sql;
  const emails: string[] = [];
  const email = (nome: string) => {
    const e = `${nome}-${randomUUID().slice(0, 8)}@example.test`;
    emails.push(e);
    return e;
  };

  beforeAll(() => {
    admin = connectAdmin(2);
    pool = connectApp(2);
  });

  afterAll(async () => {
    await admin`delete from public.users where email = any(${emails}::text[])`;
    await pool.end();
    await admin.end();
  });

  describe("contas", () => {
    it("cria o usuário com o hash argon2id (nunca a senha) e e-mail normalizado", async () => {
      const e = email("Criar");
      const { id } = await criarConta(e, "senha-forte-123", pool);
      const [linha] = await admin<{ email: string; password_hash: string }[]>`
        select email, password_hash from public.users where id = ${id}::uuid`;
      expect(linha.email).toBe(e.toLowerCase());
      expect(linha.password_hash.startsWith("$argon2id$")).toBe(true);
      expect(linha.password_hash).not.toContain("senha-forte-123");
    });

    it("e-mail duplicado (mesmo com maiúsculas) dá EmailJaCadastrado", async () => {
      const e = email("dup");
      await criarConta(e, "senha-forte-123", pool);
      await expect(criarConta(e.toUpperCase(), "outra-senha-456", pool)).rejects.toBeInstanceOf(EmailJaCadastrado);
    });

    it("login com a senha certa devolve o usuário; senha errada ou e-mail inexistente devolve null", async () => {
      const e = email("login");
      const { id } = await criarConta(e, "senha-forte-123", pool);

      expect(await autenticar(e, "senha-forte-123", pool)).toEqual({ id, email: e });
      expect(await autenticar(e, "senha-errada-999", pool)).toBeNull();
      expect(await autenticar(email("ninguem"), "senha-forte-123", pool)).toBeNull();
    });

    it("anon não cria nem lê a tabela users diretamente (só pelas funções)", async () => {
      const err = await captureError(pool.begin(async (tx) => {
        await tx.unsafe("set local role agendei_anon");
        await tx`select id from public.users`;
      }));
      expect(err?.code).toBe("42501");
    });

    it("hashPassword/verifyPassword: confere e rejeita hash malformado sem lançar", async () => {
      const h = await hashPassword("senha-de-teste");
      expect(await verifyPassword("senha-de-teste", h)).toBe(true);
      expect(await verifyPassword("outra", h)).toBe(false);
      expect(await verifyPassword("qualquer", "não-é-um-hash")).toBe(false);
    });
  });

  describe("sessões", () => {
    async function dono(): Promise<{ id: string; email: string }> {
      const e = email("sessao");
      const { id } = await criarConta(e, "senha-forte-123", pool);
      return { id, email: e };
    }

    it("sessão válida: o token devolve o usuário; só o hash fica no banco", async () => {
      const u = await dono();
      const { token, expiresAt } = await createSession(u.id, pool);

      expect(tokenValido(token)).toBe(true);
      const quem = await getSessionUser(token, pool);
      expect(quem).toEqual({ userId: u.id, email: u.email, expiresAt: expect.any(Date) });
      expect(quem!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 3600 * 1000);
      expect(expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 3600 * 1000);

      const [linha] = await admin<{ n: number }[]>`
        select count(*)::int as n from public.sessions where id_hash = ${hashToken(token)}::bytea`;
      expect(linha.n).toBe(1);
      const [vazado] = await admin<{ n: number }[]>`
        select count(*)::int as n from public.sessions where id_hash = ${Buffer.from(token)}::bytea`;
      expect(vazado.n).toBe(0);
    });

    it("token malformado ou desconhecido não é sessão", async () => {
      expect(await getSessionUser("curto", pool)).toBeNull();
      expect(await getSessionUser(randomUUID().padEnd(43, "x"), pool)).toBeNull();
    });

    it("sessão expirada não vale mais", async () => {
      const u = await dono();
      const { token } = await createSession(u.id, pool);
      await admin`update public.sessions set expires_at = now() - interval '1 second' where id_hash = ${hashToken(token)}::bytea`;
      expect(await getSessionUser(token, pool)).toBeNull();
    });

    it("renovação deslizante: uso depois de 1 min estende a validade e atualiza last_seen_at", async () => {
      const u = await dono();
      const { token } = await createSession(u.id, pool);
      await admin`
        update public.sessions
           set last_seen_at = now() - interval '2 minutes', expires_at = now() + interval '1 day'
         where id_hash = ${hashToken(token)}::bytea`;

      const quem = await getSessionUser(token, pool);
      expect(quem!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 3600 * 1000);
      const [linha] = await admin<{ last_seen_at: Date }[]>`
        select last_seen_at from public.sessions where id_hash = ${hashToken(token)}::bytea`;
      expect(Date.now() - linha.last_seen_at.getTime()).toBeLessThan(60_000);
    });

    it("destroySession (logout) invalida o token; apagar de novo não é erro", async () => {
      const u = await dono();
      const { token } = await createSession(u.id, pool);
      await destroySession(token, pool);
      expect(await getSessionUser(token, pool)).toBeNull();
      await expect(destroySession(token, pool)).resolves.toBeUndefined();
    });

    it("create_session recusa expiração no passado", async () => {
      const u = await dono();
      const err = await captureError(
        withAnon(
          (tx) => tx`select app.create_session(${u.id}::uuid, ${hashToken(randomUUID())}::bytea, now() - interval '1 minute')`,
          pool,
        ),
      );
      expect(err?.hint).toBe("invalid_session");
    });

    it("limpeza de sessões expiradas (worker) apaga só as expiradas", async () => {
      const u = await dono();
      const viva = await createSession(u.id, pool);
      const morta = await createSession(u.id, pool);
      await admin`update public.sessions set expires_at = now() - interval '1 second' where id_hash = ${hashToken(morta.token)}::bytea`;

      const apagadas = await withWorker((tx) => tx<{ n: number }[]>`select app.delete_expired_sessions() as n`, pool);
      expect(apagadas[0].n).toBeGreaterThanOrEqual(1);

      const [{ vivas, mortas }] = await admin<{ vivas: number; mortas: number }[]>`
        select count(*) filter (where id_hash = ${hashToken(viva.token)}::bytea)::int as vivas,
               count(*) filter (where id_hash = ${hashToken(morta.token)}::bytea)::int as mortas
        from public.sessions`;
      expect(vivas).toBe(1);
      expect(mortas).toBe(0);
    });
  });
});
