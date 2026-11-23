import { describe, expect, it } from "vitest";
import {
  diaDaSemana,
  diaLocal,
  diasDaAgenda,
  instanteLocal,
  janelaDaSemana,
  planejarAgendaDemo,
  somarDias,
  type EntradaAgendaDemo,
  type PessoaAgenda,
} from "../../scripts/demo/agenda";

// Planejamento da agenda demo (funções puras). Datas de 2026: 2026-11-23 é segunda-feira.

const MINUTO_MS = 60_000;
const HOJE = "2026-11-25";
/** Agora: quarta, 15h00 em SP. */
const AGORA = new Date("2026-11-25T15:00:00-03:00");

/** Equipe no formato do seed real: expediente com almoço, serviços próprios. */
const EQUIPE: PessoaAgenda[] = [
  { nome: "Odair", dias: [1, 2, 3, 4, 5, 6], blocos: [[540, 720], [780, 1080]], servicos: ["Corte e barba", "Corte na tesoura", "Barba com toalha quente", "Acerto do pezinho"] },
  { nome: "Caíque", dias: [2, 3, 4, 5, 6], blocos: [[600, 810], [870, 1200]], servicos: ["Corte e barba", "Corte na tesoura", "Acerto do pezinho"] },
  { nome: "Renan", dias: [1, 2, 3, 4, 5, 6], blocos: [[510, 750], [810, 1050]], servicos: ["Corte e barba", "Barba com toalha quente", "Acerto do pezinho"] },
];
const SERVICOS = [
  { nome: "Corte e barba", duracao: 70 },
  { nome: "Corte na tesoura", duracao: 45 },
  { nome: "Barba com toalha quente", duracao: 30 },
  { nome: "Acerto do pezinho", duracao: 15 },
];

function entrada(overrides: Partial<EntradaAgendaDemo> = {}): EntradaAgendaDemo {
  return { hoje: HOJE, agora: AGORA, equipe: EQUIPE, servicos: SERVICOS, intervalo: 10, semente: 7, ...overrides };
}

/** Minutos desde a meia-noite local de um instante UTC (SP = UTC-3). */
function minutosLocais(instante: Date): number {
  const local = new Date(instante.getTime() - 3 * 60 * MINUTO_MS);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
}

/** Contagem de reservas criadas por dia local, só nos dias da janela do painel (90 dias até hoje). */
function criadasPorDia(planos: { criadaEm: Date }[], hoje: string): Map<string, number> {
  const janela = new Set<string>();
  for (let n = -89; n <= 0; n += 1) janela.add(somarDias(hoje, n));
  const contagem = new Map<string, number>();
  for (const plano of planos) {
    const dia = diaLocal(plano.criadaEm);
    if (!janela.has(dia)) continue;
    contagem.set(dia, (contagem.get(dia) ?? 0) + 1);
  }
  return contagem;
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

describe("janelas de dias", () => {
  it("diasDaAgenda cobre o histórico e o futuro, sem domingos", () => {
    const dias = diasDaAgenda(HOJE);
    expect(dias).toContain(HOJE);
    expect(dias).toContain(somarDias(HOJE, 12));
    expect(dias).toContain(somarDias(HOJE, -120));
    for (const dia of dias) expect(diaDaSemana(dia)).not.toBe(0);
  });

  it("janelaDaSemana: de segunda a sábado da semana de hoje e da seguinte, sem domingos", () => {
    const dias = janelaDaSemana("2026-11-23");
    expect(dias[0]).toBe("2026-11-23");
    expect(dias.at(-1)).toBe("2026-12-05");
    expect(dias).toHaveLength(12);
    expect(dias).not.toContain("2026-11-29");
  });

  it("num sábado ou num domingo a semana atual continua na janela (segunda desta semana)", () => {
    expect(janelaDaSemana("2026-11-28")[0]).toBe("2026-11-23");
    expect(janelaDaSemana("2026-11-29")[0]).toBe("2026-11-23");
  });
});

describe("planejarAgendaDemo", () => {
  const planos = planejarAgendaDemo(entrada());

  it("é determinística: a mesma entrada devolve o mesmo plano", () => {
    expect(planejarAgendaDemo(entrada())).toEqual(planos);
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

  it("dia comum tem 5 a 7 reservas no total; sábado tem 7 a 9", () => {
    const porDia = new Map<string, number>();
    for (const plano of planos) {
      const dia = diaLocal(plano.inicio);
      porDia.set(dia, (porDia.get(dia) ?? 0) + 1);
    }
    for (const [dia, total] of porDia) {
      const sabado = diaDaSemana(dia) === 6;
      if (sabado) expect(total, `sábado ${dia}`).toBeGreaterThanOrEqual(7);
      else expect(total, `dia ${dia}`).toBeGreaterThanOrEqual(5);
      expect(total, `dia ${dia}`).toBeLessThanOrEqual(sabado ? 9 : 7);
    }
  });

  it("atendimento passado vira concluído, falta ou cancelado; futuro fica confirmado (com algum cancelado)", () => {
    for (const plano of planos) {
      if (plano.fim.getTime() <= AGORA.getTime()) {
        expect(["completed", "no_show", "cancelled"]).toContain(plano.status);
      } else {
        expect(["confirmed", "cancelled"]).toContain(plano.status);
      }
    }
    expect(planos.some((p) => p.status === "confirmed")).toBe(true);
    expect(planos.some((p) => p.status === "cancelled")).toBe(true);
  });

  it("created_at é sempre antes do atendimento e nunca depois de agora", () => {
    for (const plano of planos) {
      expect(plano.criadaEm.getTime()).toBeLessThan(AGORA.getTime());
      expect(plano.criadaEm.getTime()).toBeLessThan(plano.inicio.getTime());
    }
  });

  it("created_at se espalha pelos dias: nenhum dia concentra as criadas, nem o de hoje", () => {
    const diasDeCriacao = new Set(planos.map((p) => diaLocal(p.criadaEm)));
    expect(diasDeCriacao.size).toBeGreaterThanOrEqual(60);
  });

  it("o maior dia de reservas criadas fica até 2,5 vezes a mediana dos dias abertos", () => {
    const contagem = criadasPorDia(planos, HOJE);
    const diasAbertos = [...contagem.keys()].filter((dia) => diaDaSemana(dia) !== 0);
    const valores = diasAbertos.map((dia) => contagem.get(dia)!).sort((a, b) => a - b);
    const mediana = valores[Math.floor(valores.length / 2)];
    const maximo = Math.max(...valores);
    expect(maximo).toBeLessThanOrEqual(2.5 * mediana);
  });

  it("ritmo semanal: quinta a sábado criam mais reservas que domingo e segunda", () => {
    const contagem = criadasPorDia(planos, HOJE);
    const dias = [...contagem.keys()];
    const media = (dows: number[]) => {
      const valores = dias.filter((d) => dows.includes(diaDaSemana(d))).map((d) => contagem.get(d)!);
      return valores.reduce((a, b) => a + b, 0) / valores.length;
    };
    expect(media([4, 5, 6])).toBeGreaterThan(media([0, 1]));
  });

  it("variação diária: pelo menos 5 valores diferentes de criadas por dia nos últimos 30 dias", () => {
    const contagem = criadasPorDia(planos, HOJE);
    const ultimos30 = Array.from({ length: 30 }, (_, i) => somarDias(HOJE, i - 29));
    const distintos = new Set(ultimos30.map((d) => contagem.get(d) ?? 0));
    expect(distintos.size).toBeGreaterThanOrEqual(5);
  });

  it("serviço só entra se o profissional faz, e cada reserva tem cliente próprio", () => {
    for (const plano of planos) {
      const pessoa = EQUIPE.find((p) => p.nome === plano.pessoa)!;
      expect(pessoa.servicos).toContain(plano.servico);
    }
    expect(new Set(planos.map((p) => p.cliente)).size).toBe(planos.length);
  });

  it("hoje tem reservas, e o que já passou no dia não é 'confirmada'", () => {
    const hojeDoPlano = planos.filter((p) => diaLocal(p.inicio) === HOJE);
    expect(hojeDoPlano.length).toBeGreaterThan(0);
    for (const plano of hojeDoPlano) {
      if (plano.fim.getTime() <= AGORA.getTime()) expect(plano.status).not.toBe("confirmed");
    }
  });
});
