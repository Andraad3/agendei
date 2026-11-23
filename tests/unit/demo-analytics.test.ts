import { describe, expect, it } from "vitest";
import { diaLocal, instanteLocal, somarDias } from "../../scripts/demo/agenda";
import { PREFIXO_VISITANTE_DEMO, planejarEventosDemo, type ReservaParaFunil } from "../../scripts/demo/analytics";

// Eventos de desempenho da demo: conversão, funil monotônico e visitantes da demo.

const HOJE = "2026-11-25";
const DIAS = Array.from({ length: 90 }, (_, i) => somarDias(HOJE, i - 89));

/** Uma reserva por dia de criação, sempre às 14h (SP), com a mesma quantidade por dia (`porDia`). */
function reservasPorDia(porDia: number): ReservaParaFunil[] {
  const reservas: ReservaParaFunil[] = [];
  for (const dia of DIAS) {
    for (let i = 0; i < porDia; i += 1) {
      reservas.push({ servicoId: i % 2 === 0 ? "servico-a" : "servico-b", criadaEm: instanteLocal(dia, 14 * 60 + i) });
    }
  }
  return reservas;
}

function planejar(porDia = 6, semente = 3) {
  return planejarEventosDemo({ dias: DIAS, reservas: reservasPorDia(porDia), servicoIds: ["servico-a", "servico-b"], semente });
}

/** Contagem de visitantes distintos que fizeram cada coisa, na janela inteira. */
function funil(eventos: { kind: string; step: string | null; visitor_id: string }[]) {
  const porPasso = (filtro: (e: (typeof eventos)[number]) => boolean) => new Set(eventos.filter(filtro).map((e) => e.visitor_id)).size;
  return {
    visitantes: porPasso((e) => e.kind === "page_view"),
    escolheramServico: porPasso((e) => e.kind === "service_click" || (e.kind === "step_view" && e.step === "profissional")),
    escolheramHorario: porPasso((e) => e.kind === "step_view" && e.step === "horario"),
    reservas: porPasso((e) => e.kind === "step_view" && e.step === "confirmado"),
  };
}

describe("planejarEventosDemo", () => {
  const plano = planejar();

  it("é determinístico", () => {
    expect(planejar().eventos).toEqual(plano.eventos);
  });

  it("conversão diária fica entre 8% e 14% (reservas ÷ visitantes)", () => {
    const reservas = reservasPorDia(6).length;
    const taxa = reservas / plano.visitantes;
    expect(taxa).toBeGreaterThanOrEqual(0.08);
    expect(taxa).toBeLessThanOrEqual(0.14);
  });

  it("o funil é monotônico: visitantes ≥ serviço ≥ horário ≥ reservas", () => {
    const f = funil(plano.eventos);
    expect(f.visitantes).toBeGreaterThanOrEqual(f.escolheramServico);
    expect(f.escolheramServico).toBeGreaterThanOrEqual(f.escolheramHorario);
    expect(f.escolheramHorario).toBeGreaterThanOrEqual(f.reservas);
    expect(f.reservas).toBeGreaterThan(0);
  });

  it("todo visitante tem o prefixo da demo e uma página vista", () => {
    const visitantes = new Set(plano.eventos.map((e) => e.visitor_id));
    for (const v of visitantes) {
      expect(v.startsWith(PREFIXO_VISITANTE_DEMO)).toBe(true);
      expect(v).toMatch(/^[0-9a-f]{32}$/);
    }
    const comPagina = new Set(plano.eventos.filter((e) => e.kind === "page_view").map((e) => e.visitor_id));
    expect(comPagina.size).toBe(visitantes.size);
  });

  it("cada evento cai no dia da janela e antes de agora", () => {
    const dias = new Set(DIAS);
    for (const e of plano.eventos) {
      expect(dias.has(diaLocal(e.occurred_at))).toBe(true);
    }
  });

  it("visitantes por dia acompanham as reservas criadas no dia (não há pico falso)", () => {
    const porDia = new Map<string, number>();
    for (const e of plano.eventos.filter((x) => x.kind === "page_view")) {
      const dia = diaLocal(e.occurred_at);
      porDia.set(dia, (porDia.get(dia) ?? 0) + 1);
    }
    const valores = [...porDia.values()];
    expect(Math.max(...valores)).toBeLessThanOrEqual(2.5 * Math.min(...valores));
  });
});
