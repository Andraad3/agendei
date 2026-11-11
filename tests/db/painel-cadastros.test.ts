import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listarServicos, criarServico, atualizarServico, excluirServico } from "@/lib/painel/servicos";
import {
  atualizarProfissional,
  criarProfissional,
  excluirProfissional,
  listarProfissionaisEVinculos,
  listarStaff,
} from "@/lib/painel/profissionais";
import { listarHorarios, salvarHorarios } from "@/lib/painel/horarios";
import { criarBloqueio, excluirBloqueio, listarBloqueios } from "@/lib/painel/bloqueios";
import { buscarReservasDaFaixa, listarNomesDaAgenda } from "@/lib/painel/agenda";
import {
  captureError,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
  type Fixture,
  type Owner,
  type Sql,
  connectAdmin,
  connectApp,
} from "./helpers";

// Cadastros do painel (serviços, profissionais, horários, bloqueios e agenda) pelas consultas
// de lib/painel, sempre com withOwner. Cada teste cria o próprio negócio com slug aleatório.

const DIA = new Date("2035-06-11T00:00:00Z");
const DIA_SEGUINTE = new Date("2035-06-12T00:00:00Z");

describe("painel: cadastros e agenda (banco)", () => {
  let admin: Sql;
  let pool: Sql;
  let dono: Owner;
  let outro: Owner;
  let fDono: Fixture;
  let fOutro: Fixture;
  const businessIds: string[] = [];

  beforeAll(async () => {
    admin = connectAdmin(2);
    pool = connectApp(2);
    dono = await createOwner(admin, "cad-dono");
    outro = await createOwner(admin, "cad-outro");
    fDono = await createFixture(admin, dono.id);
    fOutro = await createFixture(admin, outro.id);
    businessIds.push(fDono.businessId, fOutro.businessId);
  });

  afterAll(async () => {
    await deleteBusinesses(admin, businessIds);
    await deleteOwner(admin, dono.id);
    await deleteOwner(admin, outro.id);
    await pool.end();
    await admin.end();
  });

  describe("serviços", () => {
    it("lista, cria, atualiza e exclui os do próprio negócio", async () => {
      const antes = await listarServicos(dono.id, fDono.businessId, pool);
      expect(antes.map((s) => s.name).sort()).toEqual(["Barba", "Corte"]);

      await criarServico(dono.id, fDono.businessId, { name: "Sobrancelha", durationMinutes: 15, priceCents: 1500, active: true }, pool);
      const criado = (await listarServicos(dono.id, fDono.businessId, pool)).find((s) => s.name === "Sobrancelha");
      expect(criado).toMatchObject({ duration_minutes: 15, price_cents: 1500, active: true });

      expect(
        await atualizarServico(dono.id, criado!.id, { name: "Sobrancelha", durationMinutes: 20, priceCents: 1600, active: false }, pool),
      ).toBe(true);
      expect(await excluirServico(dono.id, criado!.id, pool)).toBe(true);
      expect((await listarServicos(dono.id, fDono.businessId, pool)).map((s) => s.name)).not.toContain("Sobrancelha");
    });

    it("excluir serviço com reserva falha por FK (23503) e não apaga nada", async () => {
      await admin`
        insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period, status)
        values (${fDono.businessId}::uuid, ${fDono.staffId}::uuid, ${fDono.serviceId}::uuid, 'Antiga', 'antiga@example.test', '+5511955555555',
                tstzrange('2035-06-10T10:00:00Z'::timestamptz, '2035-06-10T10:30:00Z'::timestamptz, '[)'), 'confirmed')`;
      const err = await captureError(excluirServico(dono.id, fDono.serviceId, pool));
      expect(err?.code).toBe("23503");
      expect((await listarServicos(dono.id, fDono.businessId, pool)).map((s) => s.id)).toContain(fDono.serviceId);
    });

    it("dono não lista, altera nem exclui serviço de outro negócio", async () => {
      expect(await listarServicos(dono.id, fOutro.businessId, pool)).toEqual([]);
      expect(
        await atualizarServico(dono.id, fOutro.serviceId, { name: "X", durationMinutes: 30, priceCents: 0, active: true }, pool),
      ).toBe(false);
      expect(await excluirServico(dono.id, fOutro.serviceId, pool)).toBe(false);
      const [ainda] = await admin<{ name: string }[]>`select name from public.services where id = ${fOutro.serviceId}::uuid`;
      expect(ainda.name).toBe("Corte");
    });

    it("não cria serviço em negócio de outro dono (RLS)", async () => {
      const err = await captureError(
        criarServico(dono.id, fOutro.businessId, { name: "Invasão", durationMinutes: 30, priceCents: 0, active: true }, pool),
      );
      expect(err?.code).toBe("42501");
    });
  });

  describe("profissionais e vínculos", () => {
    it("cria o profissional com seus serviços e lê os vínculos", async () => {
      const { id } = await criarProfissional(
        dono.id,
        fDono.businessId,
        { name: "Ana", email: null, active: true, serviceIds: [fDono.serviceId, fDono.service2Id] },
        pool,
      );
      const dados = await listarProfissionaisEVinculos(dono.id, fDono.businessId, pool);
      expect(dados.staff.map((s) => s.name)).toContain("Ana");
      const vinculos = dados.vinculos.filter((v) => v.staff_id === id).map((v) => v.service_id).sort();
      expect(vinculos).toEqual([fDono.serviceId, fDono.service2Id].sort());
    });

    it("atualizar substitui os vínculos (remove um, mantém o outro)", async () => {
      const { id } = await criarProfissional(
        dono.id,
        fDono.businessId,
        { name: "Bia", email: "bia@example.test", active: true, serviceIds: [fDono.serviceId, fDono.service2Id] },
        pool,
      );
      expect(
        await atualizarProfissional(dono.id, id, { name: "Bia", email: "bia@example.test", active: true, serviceIds: [fDono.service2Id] }, pool),
      ).toBe(true);
      const vinculos = (await listarProfissionaisEVinculos(dono.id, fDono.businessId, pool)).vinculos
        .filter((v) => v.staff_id === id)
        .map((v) => v.service_id);
      expect(vinculos).toEqual([fDono.service2Id]);
    });

    it("vínculo com serviço de outro negócio é recusado (RLS de staff_services)", async () => {
      const err = await captureError(
        criarProfissional(
          dono.id,
          fDono.businessId,
          { name: "Intrusa", email: null, active: true, serviceIds: [fOutro.serviceId] },
          pool,
        ),
      );
      expect(err?.code).toBe("42501");
      expect((await listarStaff(dono.id, fDono.businessId, pool)).map((s) => s.name)).not.toContain("Intrusa");
    });

    it("dono não enxerga staff de outro dono pelas funções de leitura", async () => {
      expect(await listarStaff(dono.id, fOutro.businessId, pool)).toEqual([]);
      const dados = await listarProfissionaisEVinculos(dono.id, fOutro.businessId, pool);
      expect(dados).toEqual({ staff: [], services: [], vinculos: [] });
      expect(await listarHorarios(dono.id, fOutro.staffId, pool)).toEqual([]);
      expect(await listarBloqueios(dono.id, fOutro.staffId, pool)).toEqual([]);
      expect(await listarNomesDaAgenda(dono.id, fOutro.businessId, pool)).toEqual({ services: [], staff: [] });
    });

    it("dono não altera nem exclui profissional de outro negócio", async () => {
      expect(
        await atualizarProfissional(dono.id, fOutro.staff2Id, { name: "Hack", email: null, active: true, serviceIds: [] }, pool),
      ).toBe(false);
      expect(await excluirProfissional(dono.id, fOutro.staff2Id, pool)).toBe(false);
      const [ainda] = await admin<{ name: string }[]>`select name from public.staff where id = ${fOutro.staff2Id}::uuid`;
      expect(ainda.name).toBe("Carlos");
    });
  });

  describe("horários de funcionamento", () => {
    it("salva e relê as faixas do profissional (hora local, substitui as anteriores)", async () => {
      const faixas = [
        { weekday: 1, start: "09:00", end: "12:00" },
        { weekday: 1, start: "13:00", end: "18:00" },
        { weekday: 6, start: "08:00", end: "13:00" },
      ];
      expect(await salvarHorarios(dono.id, fDono.businessId, fDono.staffId, faixas, pool)).toBe(true);
      const lidas = await listarHorarios(dono.id, fDono.staffId, pool);
      expect(lidas).toEqual([
        { weekday: 1, start_time: "09:00:00", end_time: "12:00:00" },
        { weekday: 1, start_time: "13:00:00", end_time: "18:00:00" },
        { weekday: 6, start_time: "08:00:00", end_time: "13:00:00" },
      ]);

      expect(await salvarHorarios(dono.id, fDono.businessId, fDono.staffId, [], pool)).toBe(true);
      expect(await listarHorarios(dono.id, fDono.staffId, pool)).toEqual([]);
    });

    it("não grava horário de profissional de outro negócio", async () => {
      const faixas = [{ weekday: 2, start: "09:00", end: "10:00" }];
      expect(await salvarHorarios(dono.id, fDono.businessId, fOutro.staffId, faixas, pool)).toBe(false);
      expect(await salvarHorarios(dono.id, fOutro.businessId, fOutro.staffId, faixas, pool)).toBe(false);
      const linhas = await admin`select 1 from public.working_hours where staff_id = ${fOutro.staffId}::uuid`;
      expect(linhas).toHaveLength(7); // o seed do fixture (seg a dom) continua intacto
    });
  });

  describe("bloqueios", () => {
    it("cria e remove um bloqueio do profissional, em UTC", async () => {
      const inicio = new Date("2035-06-11T12:00:00Z");
      const fim = new Date("2035-06-11T13:00:00Z");
      expect(await criarBloqueio(dono.id, fDono.staffId, inicio, fim, pool)).toBe(true);

      const bloqueios = await listarBloqueios(dono.id, fDono.staffId, pool);
      expect(bloqueios).toHaveLength(1);
      expect(bloqueios[0].period).toBe('["2035-06-11 12:00:00+00","2035-06-11 13:00:00+00")');

      expect(await excluirBloqueio(dono.id, bloqueios[0].id, pool)).toBe(true);
      expect(await listarBloqueios(dono.id, fDono.staffId, pool)).toEqual([]);
    });

    it("não cria nem lê bloqueio de profissional de outro dono", async () => {
      const inicio = new Date("2035-06-11T12:00:00Z");
      const fim = new Date("2035-06-11T13:00:00Z");
      expect(await criarBloqueio(dono.id, fOutro.staffId, inicio, fim, pool)).toBe(false);
      expect(await listarBloqueios(dono.id, fOutro.staffId, pool)).toEqual([]);
      const linhas = await admin`select 1 from public.time_off where staff_id = ${fOutro.staffId}::uuid`;
      expect(linhas).toHaveLength(0);
    });
  });

  describe("agenda", () => {
    it("traz só reservas confirmadas que tocam a faixa, com nomes", async () => {
      const dentro = await admin<{ id: string }[]>`
        insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period, status)
        values (${fDono.businessId}::uuid, ${fDono.staffId}::uuid, ${fDono.serviceId}::uuid, 'Maria', 'maria@example.test', '+5511911111111',
                tstzrange('2035-06-11T13:00:00Z'::timestamptz, '2035-06-11T13:30:00Z'::timestamptz, '[)'), 'confirmed')
        returning id`;
      await admin`
        insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period, status)
        values (${fDono.businessId}::uuid, ${fDono.staff2Id}::uuid, ${fDono.serviceId}::uuid, 'Cancelada', 'c@example.test', '+5511922222222',
                tstzrange('2035-06-11T14:00:00Z'::timestamptz, '2035-06-11T14:30:00Z'::timestamptz, '[)'), 'cancelled')`;
      await admin`
        insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period, status)
        values (${fDono.businessId}::uuid, ${fDono.staffId}::uuid, ${fDono.serviceId}::uuid, 'Outro dia', 'd@example.test', '+5511933333333',
                tstzrange('2035-06-13T13:00:00Z'::timestamptz, '2035-06-13T13:30:00Z'::timestamptz, '[)'), 'confirmed')`;

      const reservas = await buscarReservasDaFaixa(dono.id, fDono.businessId, DIA, DIA_SEGUINTE, pool);
      expect(reservas).toEqual([
        {
          id: dentro[0].id,
          start: "2035-06-11T13:00:00.000Z",
          end: "2035-06-11T13:30:00.000Z",
          customerName: "Maria",
          customerPhone: "+5511911111111",
          serviceName: "Corte",
          staffName: "Zé",
          staffId: fDono.staffId,
          status: "confirmed",
        },
      ]);
    });

    it("dono não vê reservas de outro negócio", async () => {
      await admin`
        insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period, status)
        values (${fOutro.businessId}::uuid, ${fOutro.staffId}::uuid, ${fOutro.serviceId}::uuid, 'Alheia', 'a@example.test', '+5511944444444',
                tstzrange('2035-06-11T15:00:00Z'::timestamptz, '2035-06-11T15:30:00Z'::timestamptz, '[)'), 'confirmed')`;
      expect(await buscarReservasDaFaixa(dono.id, fOutro.businessId, DIA, DIA_SEGUINTE, pool)).toEqual([]);
      const reservasDoDono = await buscarReservasDaFaixa(dono.id, fDono.businessId, DIA, DIA_SEGUINTE, pool);
      expect(reservasDoDono.map((r) => r.customerName)).not.toContain("Alheia");
    });

    it("nomes de serviços e profissionais do próprio negócio", async () => {
      const nomes = await listarNomesDaAgenda(dono.id, fDono.businessId, pool);
      expect(nomes.services.find((s) => s.id === fDono.serviceId)?.name).toBe("Corte");
      expect(nomes.staff.find((s) => s.id === fDono.staffId)?.name).toBe("Zé");
    });
  });
});
