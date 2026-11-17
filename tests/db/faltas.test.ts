/**
 * E5: marcar e desfazer falta (lib/painel/faltas.ts, funções marcar_falta e desfazer_falta).
 * Só o dono marca, só em reserva confirmada que já começou, e só o dono do negócio.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desfazerFalta, marcarFalta } from "@/lib/painel/faltas";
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
  withStaff,
} from "./helpers";

const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;
const SQLSTATE_PERMISSAO = "42501";

describe("faltas: marcar e desfazer", () => {
  let admin: Sql;
  let pool: Sql;
  let dono: Owner;
  let outroDono: Owner;
  let f: Fixture;
  let g: Fixture;

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(2);
    dono = await createOwner(admin, "falta");
    outroDono = await createOwner(admin, "falta-outro");
    f = await createFixture(admin, dono.id);
    g = await createFixture(admin, outroDono.id);
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [f.businessId, g.businessId]);
    await deleteOwner(admin, dono.id);
    await deleteOwner(admin, outroDono.id);
    await admin.end({ timeout: 5 });
    await pool.end({ timeout: 5 });
  });

  /** Reserva direta (sem a regra de expediente): o teste controla o horário. */
  async function criarReserva(
    fx: Fixture,
    inicio: Date,
    status: "confirmed" | "no_show" | "cancelled" | "completed" = "confirmed",
    staffId = fx.staffId,
  ): Promise<string> {
    const [linha] = await admin<{ id: string }[]>`
      insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period, status)
      values (${fx.businessId}::uuid, ${staffId}::uuid, ${fx.serviceId}::uuid, 'Cliente Falta', 'falta@example.test', '+5511999990000',
              tstzrange(${inicio}::timestamptz, ${new Date(inicio.getTime() + 30 * 60_000)}::timestamptz, '[)'),
              ${status}::public.booking_status)
      returning id`;
    return linha.id;
  }

  async function statusDe(id: string): Promise<string> {
    const [linha] = await admin<{ status: string }[]>`select status::text from public.bookings where id = ${id}::uuid`;
    return linha.status;
  }

  // Cada reserva passada ganha um dia próprio: confirmadas do mesmo profissional não podem se sobrepor.
  let contadorPassado = 0;
  const passado = () => new Date(Date.now() - (3 + 2 * contadorPassado++) * DIA_MS);
  const futuro = () => new Date(Date.now() + 48 * HORA_MS);

  it("marca falta numa reserva confirmada que já começou", async () => {
    const id = await criarReserva(f, passado());
    const r = await marcarFalta(dono.id, id, pool);
    expect(r).toEqual({ ok: true, status: "no_show" });
    expect(await statusDe(id)).toBe("no_show");
  });

  it("não marca falta numa reserva futura", async () => {
    const id = await criarReserva(f, futuro());
    const r = await marcarFalta(dono.id, id, pool);
    expect(r).toEqual({ ok: false, motivo: "not_started_or_not_confirmed" });
    expect(await statusDe(id)).toBe("confirmed");
  });

  it("não marca falta numa reserva cancelada", async () => {
    const id = await criarReserva(f, passado(), "cancelled");
    const r = await marcarFalta(dono.id, id, pool);
    expect(r.ok).toBe(false);
    expect(await statusDe(id)).toBe("cancelled");
  });

  it("dono de outro negócio: não encontra a reserva (not_found), e ela não muda", async () => {
    const id = await criarReserva(g, passado());
    const r = await marcarFalta(dono.id, id, pool);
    expect(r).toEqual({ ok: false, motivo: "not_found" });
    expect(await statusDe(id)).toBe("confirmed");
  });

  it("desfazer falta volta a reserva para confirmada", async () => {
    const id = await criarReserva(f, passado(), "no_show");
    const r = await desfazerFalta(dono.id, id, pool);
    expect(r).toEqual({ ok: true, status: "confirmed" });
    expect(await statusDe(id)).toBe("confirmed");
  });

  it("desfazer falta numa reserva que não está com falta: not_no_show", async () => {
    const id = await criarReserva(f, passado());
    const r = await desfazerFalta(dono.id, id, pool);
    expect(r).toEqual({ ok: false, motivo: "not_no_show" });
    expect(await statusDe(id)).toBe("confirmed");
  });

  it("desfazer falta quando outra reserva já ocupou o horário: slot_taken, a falta continua", async () => {
    const inicio = new Date(Date.now() - 5 * HORA_MS);
    const faltou = await criarReserva(f, inicio, "no_show");
    // Outra reserva confirmada entra no mesmo horário, com o mesmo profissional.
    await criarReserva(f, inicio);
    const r = await desfazerFalta(dono.id, faltou, pool);
    expect(r).toEqual({ ok: false, motivo: "slot_taken" });
    expect(await statusDe(faltou)).toBe("no_show");
  });

  it("anon e profissional não executam marcar_falta (só o dono)", async () => {
    const id = await criarReserva(f, passado());
    const erroAnon = await captureError(
      withAnon((tx) => tx`select id from public.marcar_falta(${id}::uuid)`, pool),
    );
    expect(erroAnon?.code).toBe(SQLSTATE_PERMISSAO);

    const conta = await criarUsuario();
    await admin`update public.staff set user_id = ${conta}::uuid where id = ${f.staffId}::uuid`;
    try {
      const erroStaff = await captureError(
        withStaff(conta, (tx) => tx`select id from public.marcar_falta(${id}::uuid)`, pool),
      );
      expect(erroStaff?.code).toBe(SQLSTATE_PERMISSAO);
      expect(await statusDe(id)).toBe("confirmed");
    } finally {
      await admin`update public.staff set user_id = null where id = ${f.staffId}::uuid`;
      await admin`delete from public.users where id = ${conta}::uuid`;
    }
  });

  async function criarUsuario(): Promise<string> {
    const [linha] = await admin<{ id: string }[]>`
      insert into public.users (email, password_hash)
      values (${`falta-${randomBytes(4).toString("hex")}@example.test`}, 'hash-de-teste')
      returning id`;
    return linha.id;
  }
});
