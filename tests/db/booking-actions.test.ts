/**
 * Server actions da reserva e de cancelar/remarcar pelo token, contra o Postgres de dev.
 * Rodam com `pnpm test:db`. Chamam as funções do servidor diretamente: `next/headers`,
 * `next/navigation` e `next/server` são substituídos por versões mínimas (ver os mocks abaixo).
 *
 * Os horários são fixos num dia futuro (2035-06-11, expediente 09–18 no fixture), então não
 * dependem do relógio. Cada teste cria o próprio negócio com slug aleatório.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => new Map<string, { value: string; options?: unknown }>());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nome: string) => jar.get(nome),
    set: (nome: string, value: string, options?: unknown) => {
      jar.set(nome, { value, options });
    },
  }),
}));

vi.mock("next/navigation", () => ({
  // Igual ao Next: redirect é uma exceção com digest "NEXT_REDIRECT;<tipo>;<url>;<status>".
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;replace;${url};307;` });
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));

import { reservarHorario } from "@/app/[slug]/actions";
import { cancelarReserva, remarcarReserva } from "@/app/reserva/[token]/actions";
import { obterSegredoDoToken, signBookingToken } from "@/lib/booking-token";
import {
  type Fixture,
  type Owner,
  type Sql,
  connectAdmin,
  createBooking,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
} from "./helpers";

const DIA = "2035-06-11";
/** Início local (America/Sao_Paulo, -03:00) no dia de teste. */
const at = (hhmm: string) => `${DIA}T${hhmm}:00-03:00`;

const CLIENTE = { nome: "Maria Teste", email: "maria@example.test", telefone: "+5511999990000" };

/** Executa a action e devolve a URL do redirect que ela lança (ou falha se não redirecionar). */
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

function formReserva(f: Fixture, campos: { inicio?: string; profissional?: string; staffIds?: string[] } = {}) {
  const form = new FormData();
  form.set("slug", f.slug);
  form.set("servicoId", f.serviceId);
  form.set("profissional", campos.profissional ?? f.staffId);
  form.set("dia", DIA);
  form.set("inicio", campos.inicio ?? at("10:00"));
  form.set("staffIds", (campos.staffIds ?? [f.staffId]).join(","));
  form.set("nome", CLIENTE.nome);
  form.set("email", CLIENTE.email);
  form.set("telefone", CLIENTE.telefone);
  return form;
}

function formRemarcacao(profissional: string, candidatos: string[], inicio = at("14:00")) {
  const form = new FormData();
  form.set("dia", DIA);
  form.set("inicio", inicio);
  form.set("profissional", profissional);
  form.set("candidatos", candidatos.join(","));
  return form;
}

describe("server actions da reserva e de cancelar/remarcar (banco)", () => {
  let admin: Sql;
  const donos: Owner[] = [];
  const fixtures: Fixture[] = [];

  beforeAll(() => {
    admin = connectAdmin(2);
  });

  beforeEach(() => {
    jar.clear();
  });

  afterAll(async () => {
    await deleteBusinesses(
      admin,
      fixtures.map((f) => f.businessId),
    );
    for (const dono of donos) await deleteOwner(admin, dono.id);
    await admin.end();
  });

  async function negocio(): Promise<Fixture> {
    const dono = await createOwner(admin, "booking-actions");
    donos.push(dono);
    const f = await createFixture(admin, dono.id); // Zé e Carlos, 09–18, buffer 10, antecedência 60
    fixtures.push(f);
    return f;
  }

  async function reservaDoToken(f: Fixture, hhmm: string, staffId = f.staffId) {
    const inicio = new Date(at(hhmm));
    const [b] = await createBooking(admin, { ...f, staffId }, inicio.toISOString(), CLIENTE);
    const token = signBookingToken({ bookingId: b.id, expiresAt: inicio }, obterSegredoDoToken());
    return { id: b.id, inicio, token };
  }

  async function linhaDaReserva(id: string) {
    const [row] = await admin<{ status: string; staff_id: string; starts: Date }[]>`
      select status, staff_id, lower(period) as starts from public.bookings where id = ${id}::uuid`;
    return row;
  }

  describe("reservarHorario", () => {
    it("com sucesso: grava a reserva, o cookie de confirmação e redireciona", async () => {
      const f = await negocio();
      const alvo = await redirecionamento(() => reservarHorario({ status: "idle" }, formReserva(f)));

      expect(alvo).toBe(`/${f.slug}/confirmado`);
      const cookie = jar.get("agendei_confirmacao");
      expect(cookie).toBeDefined();
      expect(JSON.parse(cookie!.value)).toMatchObject({
        slug: f.slug,
        servicoId: f.serviceId,
        staffId: f.staffId,
        inicio: at("10:00"),
        primeiroNome: "Maria",
      });

      const [row] = await admin<{ status: string; staff_id: string; customer_email: string; starts: Date }[]>`
        select status, staff_id, customer_email, lower(period) as starts
        from public.bookings where business_id = ${f.businessId}::uuid`;
      expect(row.status).toBe("confirmed");
      expect(row.staff_id).toBe(f.staffId);
      expect(row.customer_email).toBe(CLIENTE.email);
      expect(row.starts.getTime()).toBe(new Date(at("10:00")).getTime());
    });

    it("conflito com profissional específico: devolve a lista recarregada do dia, sem o horário ocupado", async () => {
      const f = await negocio();
      await createBooking(admin, f, new Date(at("10:00")).toISOString()); // Zé ocupa 10:00

      const estado = await reservarHorario({ status: "idle" }, formReserva(f, { staffIds: [f.staffId] }));

      expect(estado.status).toBe("slot_taken");
      if (estado.status !== "slot_taken") return;
      expect(estado.mensagem).toBe("Esse horário acabou de ser ocupado, escolha outro.");
      // Só o Zé é consultado (profissional específico): 10:00 sai da lista, mas o dia continua com horários.
      expect(estado.slots.some((s) => s.start === new Date(at("10:00")).toISOString())).toBe(false);
      expect(estado.slots.length).toBeGreaterThan(0);
      expect(jar.get("agendei_confirmacao")).toBeUndefined();
    });

    it("qualquer profissional: se o primeiro candidato está ocupado, usa o próximo", async () => {
      const f = await negocio();
      await createBooking(admin, f, new Date(at("10:00")).toISOString()); // Zé ocupa 10:00

      const alvo = await redirecionamento(() =>
        reservarHorario(
          { status: "idle" },
          formReserva(f, { profissional: "any", staffIds: [f.staffId, f.staff2Id] }),
        ),
      );

      expect(alvo).toBe(`/${f.slug}/confirmado`);
      const [row] = await admin<{ staff_id: string }[]>`
        select staff_id from public.bookings
        where business_id = ${f.businessId}::uuid and staff_id = ${f.staff2Id}::uuid`;
      expect(row.staff_id).toBe(f.staff2Id);
      expect(JSON.parse(jar.get("agendei_confirmacao")!.value).staffId).toBe(f.staff2Id);
    });

    it("qualquer profissional sem nenhum candidato livre: devolve slot_taken", async () => {
      const f = await negocio();
      await createBooking(admin, f, new Date(at("10:00")).toISOString(), CLIENTE); // Zé
      await createBooking(admin, { ...f, staffId: f.staff2Id }, new Date(at("10:00")).toISOString(), CLIENTE); // Carlos

      const estado = await reservarHorario(
        { status: "idle" },
        formReserva(f, { profissional: "any", staffIds: [f.staffId, f.staff2Id] }),
      );
      expect(estado.status).toBe("slot_taken");
    });

    it("dados inválidos não chegam ao banco", async () => {
      const f = await negocio();
      const form = formReserva(f);
      form.set("email", "nao-e-email");
      const estado = await reservarHorario({ status: "idle" }, form);
      expect(estado.status).toBe("erro");
      const [{ total }] = await admin<{ total: number }[]>`
        select count(*)::int as total from public.bookings where business_id = ${f.businessId}::uuid`;
      expect(total).toBe(0);
    });
  });

  describe("cancelarReserva (token)", () => {
    it("token inválido não toca na reserva e volta à página do link", async () => {
      const f = await negocio();
      const { id } = await reservaDoToken(f, "10:00");

      const alvo = await redirecionamento(() => cancelarReserva("token-falso"));

      expect(alvo).toBe("/reserva/token-falso");
      expect((await linhaDaReserva(id)).status).toBe("confirmed");
    });

    it("token assinado com outro segredo é recusado", async () => {
      const f = await negocio();
      const { id, inicio } = await reservaDoToken(f, "10:00");
      const forjado = signBookingToken({ bookingId: id, expiresAt: inicio }, "segredo-de-outro-ambiente");

      const alvo = await redirecionamento(() => cancelarReserva(forjado));

      expect(alvo).toBe(`/reserva/${forjado}`);
      expect((await linhaDaReserva(id)).status).toBe("confirmed");
    });

    it("token expirado (início do atendimento já passou) não cancela", async () => {
      const f = await negocio();
      const { id, token } = await reservaDoToken(f, "10:00");
      const expirado = signBookingToken(
        { bookingId: id, expiresAt: new Date(Date.now() - 3_600_000) },
        obterSegredoDoToken(),
      );

      expect(await redirecionamento(() => cancelarReserva(expirado))).toBe(`/reserva/${expirado}`);
      expect((await linhaDaReserva(id)).status).toBe("confirmed");
      expect(token.length).toBeGreaterThan(0);
    });

    it("token válido cancela e avisa; de novo, avisa que não está mais confirmada", async () => {
      const f = await negocio();
      const { id, token } = await reservaDoToken(f, "10:00");

      expect(await redirecionamento(() => cancelarReserva(token))).toBe(`/reserva/${token}?aviso=cancelada`);
      expect((await linhaDaReserva(id)).status).toBe("cancelled");

      expect(await redirecionamento(() => cancelarReserva(token))).toBe(`/reserva/${token}?erro=nao_confirmada`);
    });
  });

  describe("remarcarReserva (token)", () => {
    it("token inválido não remarca", async () => {
      const f = await negocio();
      const { id } = await reservaDoToken(f, "10:00");

      const alvo = await redirecionamento(() =>
        remarcarReserva("token-falso", formRemarcacao(f.staffId, [f.staffId])),
      );

      expect(alvo).toBe("/reserva/token-falso");
      expect((await linhaDaReserva(id)).starts.getTime()).toBe(new Date(at("10:00")).getTime());
    });

    it("token expirado não remarca", async () => {
      const f = await negocio();
      const { id } = await reservaDoToken(f, "10:00");
      const expirado = signBookingToken(
        { bookingId: id, expiresAt: new Date(Date.now() - 3_600_000) },
        obterSegredoDoToken(),
      );

      const alvo = await redirecionamento(() =>
        remarcarReserva(expirado, formRemarcacao(f.staffId, [f.staffId])),
      );

      expect(alvo).toBe(`/reserva/${expirado}`);
      expect((await linhaDaReserva(id)).starts.getTime()).toBe(new Date(at("10:00")).getTime());
    });

    it("se o primeiro candidato está ocupado, usa o próximo (e a reserva muda de profissional)", async () => {
      const f = await negocio();
      await createBooking(admin, f, new Date(at("14:00")).toISOString()); // Zé ocupa 14:00
      const { id, token } = await reservaDoToken(f, "10:00");

      const alvo = await redirecionamento(() =>
        remarcarReserva(token, formRemarcacao("any", [f.staffId, f.staff2Id])),
      );

      expect(alvo).toBe(`/reserva/${token}?aviso=remarcada`);
      const linha = await linhaDaReserva(id);
      expect(linha.starts.getTime()).toBe(new Date(at("14:00")).getTime());
      expect(linha.staff_id).toBe(f.staff2Id);
    });

    it("sem candidato livre volta ao seletor do dia com erro 'indisponivel'", async () => {
      const f = await negocio();
      await createBooking(admin, f, new Date(at("14:00")).toISOString()); // Zé ocupa 14:00
      const { id, token } = await reservaDoToken(f, "10:00");

      const alvo = await redirecionamento(() =>
        remarcarReserva(token, formRemarcacao(f.staffId, [f.staffId])),
      );

      expect(alvo).toBe(`/reserva/${token}/remarcar?dia=${DIA}&profissional=${f.staffId}&erro=indisponivel`);
      expect((await linhaDaReserva(id)).starts.getTime()).toBe(new Date(at("10:00")).getTime());
    });
  });
});
