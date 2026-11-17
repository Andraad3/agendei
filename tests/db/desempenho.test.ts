/**
 * E5: consultas do painel Desempenho (lib/painel/desempenho.ts) contra o banco.
 *
 * Os dados são fixos e ancorados no relógio do banco: passado e futuro em relação a agora, para
 * a classificação da receita (realizada/prevista) bater. O período "hoje" é o dia local de amanhã,
 * assim a janela atual cobre os últimos 6 dias até amanhã e a anterior cobre os 7 dias antes dela.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buscarDesempenho } from "@/lib/painel/desempenho";
import { utcToZonedParts } from "@/lib/agenda";
import {
  type Fixture,
  type Owner,
  type Sql,
  connectAdmin,
  connectApp,
  createFixture,
  createOwner,
  deleteBusinesses,
  deleteOwner,
} from "./helpers";

const TZ = "America/Sao_Paulo";
const DIA_MS = 24 * 60 * 60 * 1000;
const HORA_MS = 60 * 60 * 1000;
const dias = (d: number) => new Date(Date.now() + d * DIA_MS);
const horas = (h: number) => new Date(Date.now() + h * HORA_MS);
const visitante = () => randomBytes(16).toString("hex");

describe("Desempenho: consultas e somas (banco)", () => {
  let admin: Sql;
  let pool: Sql;
  let dono: Owner;
  let outroDono: Owner;
  let f: Fixture;
  let g: Fixture;
  const ids = { ze: "", carlos: "" };
  const V1 = visitante();
  const V2 = visitante();
  const V3 = visitante();
  let hoje: string;

  beforeAll(async () => {
    admin = connectAdmin(3);
    pool = connectApp(3);
    dono = await createOwner(admin, "desempenho");
    outroDono = await createOwner(admin, "desempenho-outro");
    f = await createFixture(admin, dono.id);
    g = await createFixture(admin, outroDono.id);
    ids.ze = f.staffId;
    ids.carlos = f.staff2Id;
    hoje = utcToZonedParts(dias(1), TZ).date;

    // --- Eventos (visitas e cliques) ---
    const ev = (visitor: string, kind: string, quando: Date, extra: { service?: string; step?: string; biz?: string } = {}) =>
      admin`insert into public.analytics_events (business_id, kind, service_id, step, visitor_id, occurred_at)
            values (${extra.biz ?? f.businessId}::uuid, ${kind}, ${extra.service ?? null}::uuid, ${extra.step ?? null},
                    ${visitor}, ${quando})`;

    await ev(V1, "page_view", dias(-2));
    await ev(V1, "page_view", new Date(dias(-2).getTime() + HORA_MS));
    await ev(V1, "page_view", dias(-1));
    await ev(V2, "page_view", dias(-1));
    await ev(V3, "page_view", dias(-10)); // período anterior
    await ev(V1, "service_click", dias(-2), { service: f.serviceId });
    await ev(V1, "service_click", new Date(dias(-2).getTime() + 5 * 60_000), { service: f.serviceId });
    await ev(V2, "service_click", dias(-1), { service: f.service2Id });
    await ev(V1, "step_view", dias(-2), { step: "dados", service: f.serviceId });
    await ev(V1, "whatsapp_click", dias(-1));
    await ev(V2, "share_click", dias(-1));
    await ev(V2, "instagram_click", dias(-1));
    // Visitas de OUTRO negócio: não podem aparecer aqui.
    for (let i = 0; i < 50; i++) await ev(visitante(), "page_view", dias(-1), { biz: g.businessId });

    // --- Reservas ---
    const reserva = (
      staffId: string,
      serviceId: string,
      inicio: Date,
      minutos: number,
      status: string,
      criada?: Date,
    ) =>
      admin`insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email,
                                         customer_phone, period, status, created_at)
            values (${f.businessId}::uuid, ${staffId}::uuid, ${serviceId}::uuid, 'Cliente', 'c@example.test', '+5511999990000',
                    tstzrange(${inicio}::timestamptz, ${new Date(inicio.getTime() + minutos * 60_000)}::timestamptz, '[)'),
                    ${status}::public.booking_status, coalesce(${criada ?? null}::timestamptz, now()))`;

    // B1: concluída, Corte (R$ 40), Zé, há 3 dias → realizada
    await reserva(f.staffId, f.serviceId, dias(-3), 30, "completed");
    // B2: confirmada já terminada, Barba (R$ 25), Zé, há 2 dias → realizada
    await reserva(f.staffId, f.service2Id, new Date(dias(-2).getTime() + 3 * HORA_MS), 20, "confirmed");
    // B3: confirmada no futuro, Corte, Zé, daqui a 12 h → prevista
    await reserva(f.staffId, f.serviceId, horas(12), 30, "confirmed");
    // B4: cancelada, Corte, Carlos, ontem → perdida
    await reserva(f.staff2Id, f.serviceId, dias(-1), 30, "cancelled");
    // B5: falta, Barba, Zé, ontem → perdida (e uma falta)
    await reserva(f.staffId, f.service2Id, new Date(dias(-1).getTime() + 2 * HORA_MS), 20, "no_show");
    // B6: do período anterior (criada e atendida há 10 dias), concluída, Corte, Carlos
    await reserva(f.staff2Id, f.serviceId, dias(-10), 30, "completed", dias(-10));
  });

  afterAll(async () => {
    await deleteBusinesses(admin, [f.businessId, g.businessId]);
    await deleteOwner(admin, dono.id);
    await deleteOwner(admin, outroDono.id);
    await admin.end({ timeout: 5 });
    await pool.end({ timeout: 5 });
  });

  const negocio = () => ({ id: f.businessId, timezone: TZ });

  describe("período de 7 dias", () => {
    let d: Awaited<ReturnType<typeof buscarDesempenho>>;

    beforeAll(async () => {
      d = await buscarDesempenho(dono.id, negocio(), hoje, 7, pool);
    });

    it("janelas: atual termina em hoje (local) e anterior é do mesmo tamanho", () => {
      expect(d.intervalos.atual.ate).toBe(hoje);
      expect(d.intervalos.anterior.ate < d.intervalos.atual.de).toBe(true);
    });

    it("visitas e visitantes: visitantes são únicos por dia somados (V1 dia -2, V1 dia -1, V2 dia -1 = 3)", () => {
      expect(d.atual.visitas).toBe(4);
      expect(d.atual.visitantes).toBe(3);
    });

    it("reservas: as criadas no período, qualquer status (B1 a B5; B6 foi criada há 10 dias)", () => {
      expect(d.atual.reservas).toBe(5);
    });

    it("conversão = reservas ÷ visitantes (5 ÷ 3)", () => {
      expect(d.atual.conversao).toBeCloseTo(5 / 3, 10);
    });

    it("receita realizada: concluída + confirmada já terminada (R$ 40 + R$ 25 = R$ 65)", () => {
      expect(d.atual.receitaRealizada).toBe(6500);
      expect(d.atual.qtdRealizadas).toBe(2);
    });

    it("ticket médio = realizada ÷ realizadas (R$ 32,50)", () => {
      expect(d.atual.ticketMedio).toBe(3250);
    });

    it("receita prevista: confirmada que começa nos próximos 7 dias, a partir de agora (R$ 40, 1 reserva)", () => {
      expect(d.previsto).toEqual({ receita: 4000, quantidade: 1, dias: 7 });
    });

    it("receita perdida: cancelamento + falta (R$ 40 + R$ 25), com contagens", () => {
      expect(d.atual.receitaPerdida).toBe(6500);
      expect(d.atual.qtdCancelamentos).toBe(1);
      expect(d.atual.qtdFaltas).toBe(1);
    });

    it("funil: quem escolheu serviço (2) e quem escolheu horário (1)", () => {
      expect(d.atual.escolheramServico).toBe(2);
      expect(d.atual.escolheramHorario).toBe(1);
    });

    it("período anterior: 1 visita (V3), 1 reserva criada, receita realizada R$ 40", () => {
      expect(d.anterior.visitas).toBe(1);
      expect(d.anterior.visitantes).toBe(1);
      expect(d.anterior.reservas).toBe(1);
      expect(d.anterior.receitaRealizada).toBe(4000);
      expect(d.anterior.receitaPerdida).toBe(0);
    });

    it("série diária: 7 dias, sem buracos, somando visitantes e reservas", () => {
      expect(d.diario).toHaveLength(7);
      expect(d.diario.map((x) => x.dia)).toEqual([...d.diario.map((x) => x.dia)].sort());
      expect(d.diario.reduce((s, x) => s + x.visitantes, 0)).toBe(3);
      expect(d.diario.reduce((s, x) => s + x.reservas, 0)).toBe(5);
    });

    it("serviços ordenados por receita: Corte (R$ 40) antes de Barba (R$ 25), com cliques e reservas", () => {
      expect(d.servicos.map((s) => s.nome)).toEqual(["Corte", "Barba"]);
      const [corte, barba] = d.servicos;
      expect(corte.receitaRealizada).toBe(4000);
      expect(corte.cliques).toBe(2);
      expect(corte.reservas).toBe(3);
      expect(barba.receitaRealizada).toBe(2500);
      expect(barba.cliques).toBe(1);
      expect(barba.reservas).toBe(2);
    });

    it("profissionais: Zé com 4 reservas (sem cancelada), R$ 65 e 1 falta; Carlos sem reservas no período", () => {
      const ze = d.profissionais.find((p) => p.id === ids.ze)!;
      const carlos = d.profissionais.find((p) => p.id === ids.carlos)!;
      expect(ze.reservas).toBe(4);
      expect(ze.receitaRealizada).toBe(6500);
      expect(ze.faltas).toBe(1);
      expect(carlos.reservas).toBe(0);
      expect(carlos.faltas).toBe(0);
    });

    it("links: WhatsApp 1, Instagram 1, mapa 0, compartilhar 1", () => {
      expect(d.links).toEqual({ whatsapp: 1, instagram: 1, mapa: 0, compartilhar: 1 });
    });

    it("tem dados (visitas ou reservas no período atual)", () => {
      expect(d.temDados).toBe(true);
    });
  });

  it("um negócio sem nada no período: temDados falso e tudo zero (estado vazio)", async () => {
    const novo = await createOwner(admin, "desempenho-vazio");
    const vazio = await createFixture(admin, novo.id);
    try {
      const d = await buscarDesempenho(novo.id, { id: vazio.businessId, timezone: TZ }, hoje, 30, pool);
      expect(d.temDados).toBe(false);
      expect(d.atual.visitas).toBe(0);
      expect(d.atual.conversao).toBe(0);
      expect(d.atual.ticketMedio).toBe(0);
      expect(d.diario).toHaveLength(30);
    } finally {
      await deleteBusinesses(admin, [vazio.businessId]);
      await deleteOwner(admin, novo.id);
    }
  });

  it("90 dias: a janela atual passa a cobrir a visita de 10 dias atrás e a reserva criada nessa data", async () => {
    const d90 = await buscarDesempenho(dono.id, negocio(), hoje, 90, pool);
    expect(d90.diario).toHaveLength(90);
    expect(d90.atual.visitas).toBe(5);
    expect(d90.atual.reservas).toBe(6);
    expect(d90.anterior.visitas).toBe(0);
  });

  it("previsão: confirmada daqui a 40 dias fica fora dos 7 dias e entra nos 90", async () => {
    await admin`
      insert into public.bookings (business_id, staff_id, service_id, customer_name, customer_email, customer_phone, period)
      values (${f.businessId}::uuid, ${f.staff2Id}::uuid, ${f.serviceId}::uuid, 'Futuro', 'futuro@example.test', '+5511999990000',
              tstzrange(${dias(40)}::timestamptz, ${new Date(dias(40).getTime() + 30 * 60_000)}::timestamptz, '[)'))`;
    const d7 = await buscarDesempenho(dono.id, negocio(), hoje, 7, pool);
    const d90 = await buscarDesempenho(dono.id, negocio(), hoje, 90, pool);
    expect(d7.previsto.quantidade).toBe(1);
    expect(d90.previsto).toEqual({ receita: 8000, quantidade: 2, dias: 90 });
  });
});
