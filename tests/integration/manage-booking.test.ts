/**
 * Testes de integração de cancelar e remarcar (T7). Rodam com `pnpm test:db`.
 *
 * Cada teste usa o próprio negócio (createFixture) com slug aleatório. Os horários são
 * ancorados no relógio do banco (now()), então os testes não dependem do dia de hoje.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cancelarReserva, remarcarReserva } from "@/app/reserva/[token]/actions";
import { obterSegredoDoToken, signBookingToken } from "@/lib/booking-token";
import {
  type Fixture,
  type Owner,
  type Sql,
  anonClient,
  captureError,
  connect,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
} from "./helpers";

/** Início do atendimento: topo da hora daqui a `plus` (intervalo SQL, ex.: "72 hours"). */
async function topOfHourFromNow(sql: Sql, plus: string): Promise<Date> {
  const [row] = await sql<{ t: Date }[]>`select date_trunc('hour', now() + ${plus}::interval) as t`;
  return row.t;
}

/** Deixa o profissional disponível a qualquer hora (a regra de expediente é testada em create-booking). */
async function openAllDay(sql: Sql, staffId: string) {
  await sql`
    update public.working_hours set start_time = '00:00', end_time = '24:00'
    where staff_id = ${staffId}::uuid`;
}

async function setCancelNotice(sql: Sql, businessId: string, minutos: number) {
  await sql`update public.businesses set cancel_notice_minutes = ${minutos} where id = ${businessId}::uuid`;
}

async function bookingRow(sql: Sql, id: string) {
  const [row] = await sql<
    { status: string; staff_id: string; starts: Date; ends: Date }[]
  >`select status, staff_id, lower(period) as starts, upper(period) as ends
    from public.bookings where id = ${id}::uuid`;
  return row;
}

async function jobsOf(sql: Sql, bookingId: string) {
  return sql<
    { type: string; key: string; run_at: Date; done_at: Date | null; payload: Record<string, unknown> }[]
  >`select type, idempotency_key as key, run_at, done_at, payload
    from public.jobs
    where payload->>'booking_id' = ${bookingId}
    order by idempotency_key`;
}

/** Chama reschedule_booking e devolve o erro (ou null em sucesso). */
function reschedule(sql: Sql, id: string, novoInicio: Date, staffId: string | null = null) {
  return captureError(
    sql`select * from public.reschedule_booking(${id}::uuid, ${novoInicio.toISOString()}::timestamptz, ${staffId}::uuid)`,
  );
}

function cancel(sql: Sql, id: string) {
  return captureError(sql`select * from public.cancel_booking(${id}::uuid)`);
}

describe("cancelar e remarcar pelo cliente (T7)", () => {
  let admin: Sql;
  /** Um dono por negócio (um negócio por dono, ver a migration 20261111000200). */
  const donos: Owner[] = [];
  const fixtures: Fixture[] = [];
  let ultimoDono: Owner;

  beforeAll(async () => {
    admin = connect(4);
  });

  afterAll(async () => {
    await deleteBusinesses(
      admin,
      fixtures.map((f) => f.businessId),
    );
    for (const dono of donos) await deleteOwner(dono.id);
    await admin.end();
  });

  /** Negócio novo para o teste, com expediente livre e antecedência padrão (120 min). */
  async function novoNegocio(): Promise<Fixture> {
    ultimoDono = await createOwner("manage");
    donos.push(ultimoDono);
    const f = await createFixture(admin, ultimoDono.id);
    await openAllDay(admin, f.staffId);
    await openAllDay(admin, f.staff2Id);
    fixtures.push(f);
    return f;
  }

  /** Reserva confirmada `horas` à frente (horário cheio). */
  async function reservar(f: Fixture, horas: number) {
    const inicio = await topOfHourFromNow(admin, `${horas} hours`);
    const [b] = await createBooking(admin, f, inicio.toISOString());
    return { id: b.id as string, inicio };
  }

  describe("cancel_booking", () => {
    it("cancelar remove o lembrete pendente e não mexe em jobs já concluídos", async () => {
      const f = await novoNegocio();
      const { id } = await reservar(f, 72);

      // Um lembrete já concluído (histórico) e um pendente, com a chave de remarcação.
      await admin`update public.jobs set done_at = now() where idempotency_key = ${"send_reminder:" + id}`;
      await admin`
        insert into public.jobs (type, payload, run_at, idempotency_key)
        values ('send_reminder', ${admin.json({ booking_id: id })}, now() + interval '2 days',
                ${"send_reminder:" + id + ":123"})`;

      const antes = await jobsOf(admin, id);
      expect(antes.filter((j) => j.type === "send_reminder")).toHaveLength(2);

      expect(await cancel(admin, id)).toBeNull();
      expect((await bookingRow(admin, id)).status).toBe("cancelled");

      const depois = await jobsOf(admin, id);
      const lembretes = depois.filter((j) => j.type === "send_reminder");
      expect(lembretes.map((j) => j.key)).toEqual(["send_reminder:" + id]);
      expect(lembretes[0].done_at).not.toBeNull();
      // A confirmação (já enviada ou pendente) não é tocada pelo cancelamento.
      expect(depois.some((j) => j.type === "send_confirmation")).toBe(true);
    });

    it("cancelamento dentro do prazo mínimo é recusado", async () => {
      const f = await novoNegocio();
      // Prazo de 5 h: uma reserva daqui a 3 h já está dentro dele.
      await setCancelNotice(admin, f.businessId, 300);
      const { id } = await reservar(f, 3);

      const err = await cancel(admin, id);
      expect(err?.hint).toBe("cancel_notice");
      expect((await bookingRow(admin, id)).status).toBe("confirmed");
    });

    it("cancelamento fora do prazo é aceito", async () => {
      const f = await novoNegocio();
      const { id } = await reservar(f, 72);
      expect(await cancel(admin, id)).toBeNull();
      expect((await bookingRow(admin, id)).status).toBe("cancelled");
    });

    it("reserva inexistente, ou já cancelada, tem hint próprio", async () => {
      const f = await novoNegocio();
      const { id } = await reservar(f, 72);
      expect((await cancel(admin, randomUUID()))?.hint).toBe("not_found");
      expect(await cancel(admin, id)).toBeNull();
      expect((await cancel(admin, id))?.hint).toBe("not_confirmed");
    });
  });

  describe("reschedule_booking", () => {
    it("remarcar para horário livre move a reserva e o lembrete (sai o antigo, entra o novo)", async () => {
      const f = await novoNegocio();
      const { id, inicio } = await reservar(f, 72);
      const antigoChave = "send_reminder:" + id;
      expect((await jobsOf(admin, id)).map((j) => j.key)).toContain(antigoChave);

      const novo = new Date(inicio.getTime() + 24 * 3_600_000); // +24 h, ainda longe o bastante
      expect(await reschedule(admin, id, novo)).toBeNull();

      const linha = await bookingRow(admin, id);
      expect(linha.status).toBe("confirmed");
      expect(linha.starts.getTime()).toBe(novo.getTime());
      expect(linha.ends.getTime() - linha.starts.getTime()).toBe(30 * 60_000);

      const jobs = await jobsOf(admin, id);
      const epoch = Math.floor(novo.getTime() / 1000);
      const lembretes = jobs.filter((j) => j.type === "send_reminder");
      expect(lembretes.map((j) => j.key)).toEqual([`send_reminder:${id}:${epoch}`]);
      expect(lembretes[0].run_at.getTime()).toBe(novo.getTime() - 24 * 3_600_000);
      expect(lembretes[0].payload.starts_at).toBe(novo.toISOString());

      // A confirmação original continua lá; a de remarcação tem chave própria.
      const remarcacao = jobs.find((j) => j.type === "send_confirmation" && j.payload.rescheduled === true);
      expect(remarcacao?.key).toBe(`send_confirmation:${id}:${epoch}`);
      expect(jobs.some((j) => j.key === `send_confirmation:${id}`)).toBe(true);
    });

    it("remarcar para horário ocupado dá slot_taken", async () => {
      const f = await novoNegocio();
      const a = await reservar(f, 72);
      const b = await reservar(f, 80);
      const err = await reschedule(admin, b.id, a.inicio);
      expect(err?.hint).toBe("slot_taken");
      expect((await bookingRow(admin, b.id)).starts.getTime()).toBe(b.inicio.getTime());
    });

    it("remarcar respeita o buffer ignorando a própria reserva (15 min depois do próprio horário)", async () => {
      const f = await novoNegocio();
      const { id, inicio } = await reservar(f, 72);
      // Corte de 30 min com buffer de 10 min: o próprio atendimento não conta contra si.
      const deslocado = new Date(inicio.getTime() + 15 * 60_000);
      expect(await reschedule(admin, id, deslocado)).toBeNull();
      expect((await bookingRow(admin, id)).starts.getTime()).toBe(deslocado.getTime());
    });

    it("remarcar com buffer tocando OUTRA reserva dá slot_taken", async () => {
      const f = await novoNegocio();
      const outra = await reservar(f, 80);
      const { id } = await reservar(f, 72);
      // Termina 5 min antes da outra: falta buffer de 10 min.
      const colado = new Date(outra.inicio.getTime() - 35 * 60_000);
      expect((await reschedule(admin, id, colado))?.hint).toBe("slot_taken");
    });

    it("trocar de profissional funciona e a reserva passa a ser do novo profissional", async () => {
      const f = await novoNegocio();
      const { id, inicio } = await reservar(f, 72);
      expect(await reschedule(admin, id, inicio, f.staff2Id)).toBeNull();
      expect((await bookingRow(admin, id)).staff_id).toBe(f.staff2Id);
    });

    it("cancel_notice conta a partir do horário antigo", async () => {
      const f = await novoNegocio();
      await setCancelNotice(admin, f.businessId, 300);
      const { id, inicio } = await reservar(f, 3);
      const err = await reschedule(admin, id, new Date(inicio.getTime() + 24 * 3_600_000));
      expect(err?.hint).toBe("cancel_notice");
      expect((await bookingRow(admin, id)).starts.getTime()).toBe(inicio.getTime());
    });

    it("remarcar para dentro de 24 h não cria lembrete novo", async () => {
      const f = await novoNegocio();
      const { id } = await reservar(f, 72);
      const perto = await topOfHourFromNow(admin, "5 hours");
      expect(await reschedule(admin, id, perto)).toBeNull();
      const lembretes = (await jobsOf(admin, id)).filter((j) => j.type === "send_reminder" && j.done_at === null);
      expect(lembretes).toHaveLength(0);
    });
  });

  describe("get_booking_for_manage", () => {
    it("devolve o necessário para a tela, com só o primeiro nome do cliente", async () => {
      const f = await novoNegocio();
      const { id, inicio } = await reservar(f, 72);
      const [dados] = await admin<
        { customer_first_name: string; service_name: string; staff_name: string; business_timezone: string; cancel_notice_minutes: number; starts_at: Date }[]
      >`select * from public.get_booking_for_manage(${id}::uuid)`;
      expect(dados.customer_first_name).toBe("Cliente");
      expect(dados.service_name).toBe("Corte");
      expect(dados.staff_name).toBe("Zé");
      expect(dados.business_timezone).toBe("America/Sao_Paulo");
      expect(dados.cancel_notice_minutes).toBe(120);
      expect(dados.starts_at.getTime()).toBe(inicio.getTime());
    });
  });

  describe("permissões", () => {
    const funcoes = [
      "public.cancel_booking(uuid)",
      "public.reschedule_booking(uuid, timestamptz, uuid)",
      "public.get_booking_for_manage(uuid)",
    ];

    it("anon e authenticated não têm EXECUTE nas três funções (nem no helper)", async () => {
      for (const role of ["anon", "authenticated"]) {
        for (const fn of [...funcoes, "public._check_booking_slot(uuid, uuid, uuid, timestamptz, uuid)"]) {
          const [{ ok }] = await admin<{ ok: boolean }[]>`
            select has_function_privilege(${role}, ${fn}, 'EXECUTE') as ok`;
          expect(ok, `${role} não deveria executar ${fn}`).toBe(false);
        }
      }
    });

    it("service_role executa as três funções", async () => {
      for (const fn of funcoes) {
        const [{ ok }] = await admin<{ ok: boolean }[]>`
          select has_function_privilege('service_role', ${fn}, 'EXECUTE') as ok`;
        expect(ok, fn).toBe(true);
      }
    });

    it("chamada real pela API com anon e com authenticated é negada (42501) e não altera a reserva", async () => {
      const f = await novoNegocio();
      const { id, inicio } = await reservar(f, 72);

      const anon = anonClient();
      const logado = anonClient();
      const { error: loginError } = await logado.auth.signInWithPassword({
        email: ultimoDono.email,
        password: ultimoDono.password,
      });
      expect(loginError).toBeNull();

      const novo = new Date(inicio.getTime() + 24 * 3_600_000).toISOString();
      for (const [papel, cliente] of [
        ["anon", anon],
        ["authenticated", logado],
      ] as const) {
        const cancelar = await cliente.rpc("cancel_booking", { p_booking_id: id });
        expect(cancelar.error?.code, `${papel} cancelar`).toBe("42501");

        const remarcar = await cliente.rpc("reschedule_booking", {
          p_booking_id: id,
          p_new_start: novo,
          p_new_staff_id: null,
        });
        expect(remarcar.error?.code, `${papel} remarcar`).toBe("42501");

        const consultar = await cliente.rpc("get_booking_for_manage", { p_booking_id: id });
        expect(consultar.error?.code, `${papel} consultar`).toBe("42501");
      }
      const linha = await bookingRow(admin, id);
      expect(linha.status).toBe("confirmed");
      expect(linha.starts.getTime()).toBe(inicio.getTime());
    });
  });
});

describe("server actions de cancelar e remarcar (T7)", () => {
  let admin: Sql;
  const donos: Owner[] = [];
  const fixtures: Fixture[] = [];

  beforeAll(() => {
    admin = connect(2);
  });

  afterAll(async () => {
    await deleteBusinesses(
      admin,
      fixtures.map((f) => f.businessId),
    );
    for (const dono of donos) await deleteOwner(dono.id);
    await admin.end();
  });

  async function negocio(): Promise<Fixture> {
    const dono = await createOwner("action");
    donos.push(dono);
    const f = await createFixture(admin, dono.id);
    await openAllDay(admin, f.staffId);
    await openAllDay(admin, f.staff2Id);
    fixtures.push(f);
    return f;
  }

  async function reservaComToken(f: Fixture, horas: number) {
    const inicio = await topOfHourFromNow(admin, `${horas} hours`);
    const [b] = await createBooking(admin, f, inicio.toISOString());
    const token = signBookingToken({ bookingId: b.id, expiresAt: inicio }, obterSegredoDoToken());
    return { id: b.id as string, inicio, token };
  }

  /** Executa a action e devolve a URL do redirect que ela lança (Next usa redirect como exceção). */
  async function redirecionamento(executar: () => Promise<unknown>): Promise<string> {
    try {
      await executar();
    } catch (err) {
      const digest = (err as { digest?: unknown }).digest;
      if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT")) {
        return digest.split(";")[2];
      }
      throw err;
    }
    throw new Error("a action não redirecionou");
  }

  it("cancelarReserva com token inválido não toca na reserva e volta à página do link", async () => {
    const f = await negocio();
    const { id, token } = await reservaComToken(f, 72);
    const alvo = await redirecionamento(() => cancelarReserva("token-falso"));
    expect(alvo).toBe("/reserva/token-falso");
    expect((await bookingRow(admin, id)).status).toBe("confirmed");
    expect(token.length).toBeGreaterThan(0);
  });

  it("cancelarReserva com token válido cancela e avisa; de novo, avisa que não está mais confirmada", async () => {
    const f = await negocio();
    const { id, token } = await reservaComToken(f, 72);
    expect(await redirecionamento(() => cancelarReserva(token))).toBe(`/reserva/${token}?aviso=cancelada`);
    expect((await bookingRow(admin, id)).status).toBe("cancelled");
    expect(await redirecionamento(() => cancelarReserva(token))).toBe(`/reserva/${token}?erro=nao_confirmada`);
  });

  it("remarcarReserva: se o primeiro candidato está ocupado, usa o próximo", async () => {
    const f = await negocio();
    const ocupado = await reservaComToken(f, 80); // Zé ocupa o horário-alvo
    const { id, token } = await reservaComToken(f, 72);
    const alvo = ocupado.inicio;
    const form = new FormData();
    form.set("dia", "2026-12-01");
    form.set("inicio", alvo.toISOString());
    form.set("profissional", "any");
    form.set("candidatos", `${f.staffId},${f.staff2Id}`);

    expect(await redirecionamento(() => remarcarReserva(token, form))).toBe(`/reserva/${token}?aviso=remarcada`);
    const linha = await bookingRow(admin, id);
    expect(linha.starts.getTime()).toBe(alvo.getTime());
    expect(linha.staff_id).toBe(f.staff2Id);
  });

  it("remarcarReserva: sem candidato livre volta ao seletor do dia com erro 'indisponivel'", async () => {
    const f = await negocio();
    const ocupado = await reservaComToken(f, 80);
    const { id, token } = await reservaComToken(f, 72);
    const form = new FormData();
    form.set("dia", "2026-12-01");
    form.set("inicio", ocupado.inicio.toISOString());
    form.set("profissional", f.staffId);
    form.set("candidatos", f.staffId);

    expect(await redirecionamento(() => remarcarReserva(token, form))).toBe(
      `/reserva/${token}/remarcar?dia=2026-12-01&profissional=${f.staffId}&erro=indisponivel`,
    );
    expect((await bookingRow(admin, id)).starts.getTime()).not.toBe(ocupado.inicio.getTime());
  });
});
