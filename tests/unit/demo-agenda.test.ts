import { describe, expect, it } from "vitest";
import {
  diaDaSemana,
  diaLocal,
  instanteLocal,
  janelaDaSemana,
  planejarAgendaDemo,
  somarDias,
  type EntradaAgendaDemo,
  type PessoaAgenda,
} from "../../scripts/demo/agenda";

// Planejamento da agenda demo (funções puras). Datas de 2026: 2026-11-23 é segunda-feira.

const MINUTO_MS = 60_000;

/** Equipe de teste com almoço no meio do expediente, como a da demo. */
const EQUIPE: PessoaAgenda[] = [
  { nome: "Odair", dias: [1, 2, 3, 4, 5, 6], blocos: [[540, 720], [780, 1080]], servicos: ["Corte", "Barba"] },
  { nome: "Caíque", dias: [2, 3, 4, 5, 6], blocos: [[600, 810], [870, 1200]], servicos: ["Corte"] },
];
const SERVICOS = [
  { nome: "Corte", duracao: 45 },
  { nome: "Barba", duracao: 30 },
];

function entrada(agora: Date, dias: string[]): EntradaAgendaDemo {
  return { dias, agora, equipe: EQUIPE, servicos: SERVICOS, intervalo: 10, semente: 7 };
}

/** Minutos desde a meia-noite local de um instante UTC (SP = UTC-3). */
function minutosLocais(instante: Date): number {
  const local = new Date(instante.getTime() - 3 * 60 * MINUTO_MS);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
}

describe("datas", () => {
  it("instanteLocal converte horário de São Paulo para UTC (UTC-3)", () => {
    expect(instanteLocal("2026-11-23", 9 * 60).toISOString()).toBe("2026-11-23T12:00:00.000Z");
    // Minutos além de 23:59 viram o dia seguinte, como em qualquer hora local.
    expect(instanteLocal("2026-11-23", 24 * 60 + 30).toISOString()).toBe("2026-11-24T03:30:00.000Z");
  });

  it("somarDias e diaDaSemana (0 = domingo)", () => {
    expect(somarDias("2026-11-23", 6)).toBe("2026-11-29");
    expect(somarDias("2026-12-01", -1)).toBe("2026-11-30");
    expect(diaDaSemana("2026-11-23")).toBe(1);
    expect(diaDaSemana("2026-11-29")).toBe(0);
  });

  it("diaLocal usa o dia de São Paulo, não o UTC", () => {
    // 02:00 UTC do dia 24 ainda é o dia 23 em São Paulo.
    expect(diaLocal(new Date("2026-11-24T02:00:00Z"))).toBe("2026-11-23");
  });
});

describe("janelaDaSemana", () => {
  it("de segunda a sábado da semana de hoje e da seguinte, sem domingos", () => {
    const dias = janelaDaSemana("2026-11-23");
    expect(dias[0]).toBe("2026-11-23");
    expect(dias.at(-1)).toBe("2026-12-05");
    expect(dias).toHaveLength(12);
    expect(dias).not.toContain("2026-11-29");
    for (const dia of dias) expect(diaDaSemana(dia)).not.toBe(0);
  });

  it("num sábado ou num domingo a semana atual continua na janela (segunda desta semana)", () => {
    expect(janelaDaSemana("2026-11-28")[0]).toBe("2026-11-23");
    expect(janelaDaSemana("2026-11-29")[0]).toBe("2026-11-23");
    expect(janelaDaSemana("2026-11-29")).toContain("2026-11-28");
  });
});

describe("planejarAgendaDemo", () => {
  const agora = new Date("2026-11-25T15:00:00-03:00");
  const dias = janelaDaSemana("2026-11-23");
  const planos = planejarAgendaDemo(entrada(agora, dias));

  it("é determinística: a mesma entrada devolve o mesmo plano", () => {
    expect(planejarAgendaDemo(entrada(agora, dias))).toEqual(planos);
  });

  it("nunca sobrepõe reservas do mesmo profissional, com o intervalo entre atendimentos", () => {
    for (const pessoa of EQUIPE) {
      const dela = planos.filter((p) => p.pessoa === pessoa.nome).sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
      for (let i = 1; i < dela.length; i += 1) {
        const folga = (dela[i].inicio.getTime() - dela[i - 1].fim.getTime()) / MINUTO_MS;
        expect(folga, `${pessoa.nome} entre ${dela[i - 1].inicio.toISOString()} e ${dela[i].inicio.toISOString()}`).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it("fica dentro do expediente e respeita o almoço de cada profissional", () => {
    for (const plano of planos) {
      const pessoa = EQUIPE.find((p) => p.nome === plano.pessoa)!;
      expect(pessoa.dias).toContain(diaDaSemana(diaLocal(plano.inicio)));
      const ini = minutosLocais(plano.inicio);
      const fim = minutosLocais(plano.fim);
      const dentroDeUmBloco = pessoa.blocos.some(([a, b]) => ini >= a && fim <= b);
      expect(dentroDeUmBloco, `${plano.pessoa} ${plano.servico} às ${ini}`).toBe(true);
    }
  });

  it("nunca tem reserva no domingo", () => {
    for (const plano of planos) expect(diaDaSemana(diaLocal(plano.inicio))).not.toBe(0);
  });

  it("atendimento passado vira concluído, falta ou cancelado; futuro fica confirmado (com algum cancelado)", () => {
    for (const plano of planos) {
      if (plano.fim.getTime() <= agora.getTime()) {
        expect(["completed", "no_show", "cancelled"]).toContain(plano.status);
      } else {
        expect(["confirmed", "cancelled"]).toContain(plano.status);
      }
    }
    expect(planos.some((p) => p.status === "confirmed")).toBe(true);
  });

  it("created_at nunca é o instante do seed, nunca está no futuro e se espalha pelos dias", () => {
    for (const plano of planos) {
      expect(plano.criadaEm.getTime()).toBeLessThan(agora.getTime());
      expect(plano.criadaEm.getTime()).toBeLessThan(plano.inicio.getTime());
    }
    const diasDeCriacao = new Set(planos.map((p) => diaLocal(p.criadaEm)));
    expect(diasDeCriacao.size).toBeGreaterThanOrEqual(5);
  });

  it("serviço só entra se o profissional faz (e o cliente muda a cada reserva)", () => {
    for (const plano of planos) {
      const pessoa = EQUIPE.find((p) => p.nome === plano.pessoa)!;
      expect(pessoa.servicos).toContain(plano.servico);
    }
    expect(new Set(planos.map((p) => p.cliente)).size).toBe(planos.length);
  });
});
