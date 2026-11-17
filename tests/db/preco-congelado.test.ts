/**
 * E5: bookings.price_cents. A reserva guarda o preço do serviço no momento em que é criada: mudar
 * o preço depois não altera a receita do passado. Anon e profissional não leem a coluna.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pgHint } from "@/lib/db/client";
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

const SQLSTATE_PERMISSAO = "42501";
// Data fixa no futuro distante: a antecedência mínima não atrapalha.
const DIA = "2035-06-11";

describe("bookings.price_cents: preço congelado na reserva", () => {
  let admin: Sql;
  let pool: Sql;
  let dono: Owner;
  let f: Fixture;

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(2);
    dono = await createOwner(admin, "preco");
    f = await createFixture(admin, dono.id);
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [f.businessId]);
    await deleteOwner(admin, dono.id);
    await admin.end({ timeout: 5 });
    await pool.end({ timeout: 5 });
  });

  /** create_booking como a página pública e devolve o preço gravado na reserva. */
  async function reservarEVerPreco(inicio: string, serviceId = f.serviceId): Promise<{ id: string; price_cents: number }> {
    const [linha] = await withAnon(
      (tx) => tx<{ id: string; price_cents: number }[]>`
        select id, price_cents from public.create_booking(
          ${f.businessId}::uuid, ${serviceId}::uuid, ${f.staffId}::uuid, ${inicio}::timestamptz,
          'Cliente Preço', 'preco@example.test', '+5511999990000')`,
      pool,
    );
    return linha;
  }

  it("create_booking grava o preço atual do serviço (Corte: R$ 40,00)", async () => {
    const reserva = await reservarEVerPreco(`${DIA}T09:00:00-03:00`);
    expect(reserva.price_cents).toBe(4000);
  });

  it("mudar o preço do serviço depois não altera a reserva já feita", async () => {
    const antiga = await reservarEVerPreco(`${DIA}T10:00:00-03:00`);
    await admin`update public.services set price_cents = 9000 where id = ${f.serviceId}::uuid`;
    try {
      const [linha] = await admin<{ price_cents: number }[]>`
        select price_cents from public.bookings where id = ${antiga.id}::uuid`;
      expect(linha.price_cents).toBe(4000);
      const nova = await reservarEVerPreco(`${DIA}T11:00:00-03:00`);
      expect(nova.price_cents).toBe(9000);
    } finally {
      await admin`update public.services set price_cents = 4000 where id = ${f.serviceId}::uuid`;
    }
  });

  it("o preço da reserva não pode ser alterado (nem pelo dono, que tem UPDATE na tabela)", async () => {
    const reserva = await reservarEVerPreco(`${DIA}T12:00:00-03:00`);
    const erro = await captureError(
      withOwner(
        dono.id,
        (tx) => tx`update public.bookings set price_cents = 1 where id = ${reserva.id}::uuid`,
        pool,
      ),
    );
    expect(erro).not.toBeNull();
    expect(pgHint(erro)).toBe("price_frozen");
  });

  it("o dono lê o preço da própria reserva", async () => {
    const reserva = await reservarEVerPreco(`${DIA}T13:00:00-03:00`);
    const [linha] = await withOwner(
      dono.id,
      (tx) => tx<{ price_cents: number }[]>`select price_cents from public.bookings where id = ${reserva.id}::uuid`,
      pool,
    );
    expect(linha.price_cents).toBe(4000);
  });

  it("anon não lê a coluna (nem a tabela)", async () => {
    const erro = await captureError(withAnon((tx) => tx`select price_cents from public.bookings`, pool));
    expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
  });

  it("profissional não lê o preço (a lista de colunas do painel dele não inclui price_cents)", async () => {
    const conta = await criarUsuario();
    await admin`update public.staff set user_id = ${conta}::uuid where id = ${f.staffId}::uuid`;
    try {
      const erro = await captureError(
        withStaff(conta, (tx) => tx`select price_cents from public.bookings`, pool),
      );
      expect(erro?.code).toBe(SQLSTATE_PERMISSAO);
    } finally {
      await admin`update public.staff set user_id = null where id = ${f.staffId}::uuid`;
      await admin`delete from public.users where id = ${conta}::uuid`;
    }
  });

  it("toda reserva existente tem preço (backfill + not null)", async () => {
    const [linha] = await admin<{ n: number }[]>`
      select count(*)::int as n from public.bookings where price_cents is null`;
    expect(linha.n).toBe(0);
  });

  async function criarUsuario(): Promise<string> {
    const [linha] = await admin<{ id: string }[]>`
      insert into public.users (email, password_hash)
      values (${`preco-${randomUUID().slice(0, 8)}@example.test`}, ${randomBytes(8).toString("hex")})
      returning id`;
    return linha.id;
  }
});
