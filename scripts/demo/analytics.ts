/**
 * Eventos de desempenho da demonstração (E5). Função pura: a partir das reservas já criadas, gera
 * os visitantes de cada dia e os eventos de página, serviço, passos e links.
 *
 * Por dia: reservas criadas = R; visitantes = R / conversão, com conversão entre 9% e 13%. Cada
 * reserva ganha uma trilha própria de visitante (página, passos, confirmação) antes do `created_at`.
 * Os demais visitantes não reservam: param na página, no serviço ou nos passos, sempre num funil
 * aninhado (quem chega a um passo passou pelos anteriores), então o funil fica monotônico.
 */
import { diaLocal, geradorDeNumeros, instanteLocal } from "./agenda";

/** Prefixo que marca os visitantes da demo (o seed apaga só os eventos com este prefixo). */
export const PREFIXO_VISITANTE_DEMO = "5e6d0de00000";

const MINUTO_MS = 60_000;
/** Faixa de conversão diária (reservas ÷ visitantes). */
const CONVERSAO_MINIMA = 0.09;
const CONVERSAO_MAXIMA = 0.13;

export type ReservaParaFunil = { servicoId: string; criadaEm: Date };

export type EventoPlanejado = {
  kind: string;
  service_id: string | null;
  step: string | null;
  visitor_id: string;
  occurred_at: Date;
};

export type PlanoDeEventos = { visitantes: number; eventos: EventoPlanejado[] };

/** Identificador de visitante no formato do app (32 hex), com o prefixo que marca a demo. */
function visitanteSintetico(sorteio: () => number): string {
  let sufixo = "";
  for (let i = 0; i < 32 - PREFIXO_VISITANTE_DEMO.length; i += 1) {
    sufixo += Math.floor(sorteio() * 16).toString(16);
  }
  return PREFIXO_VISITANTE_DEMO + sufixo;
}

/**
 * Eventos dos dias informados (cada um no formato "AAAA-MM-DD", dia local). Reservas fora desses
 * dias são ignoradas. Semente fixa: a mesma entrada gera os mesmos eventos.
 */
export function planejarEventosDemo(entrada: {
  dias: readonly string[];
  reservas: readonly ReservaParaFunil[];
  servicoIds: readonly string[];
  semente: number;
}): PlanoDeEventos {
  const sorteio = geradorDeNumeros(entrada.semente);
  const diasDaJanela = new Set(entrada.dias);
  const reservasPorDia = new Map<string, ReservaParaFunil[]>();
  for (const reserva of entrada.reservas) {
    const dia = diaLocal(reserva.criadaEm);
    if (!diasDaJanela.has(dia)) continue;
    const lista = reservasPorDia.get(dia) ?? [];
    lista.push(reserva);
    reservasPorDia.set(dia, lista);
  }

  const eventos: EventoPlanejado[] = [];
  let visitantes = 0;
  const servicoAleatorio = () => entrada.servicoIds[Math.floor(sorteio() * entrada.servicoIds.length)];

  for (const dia of entrada.dias) {
    const reservasDoDia = reservasPorDia.get(dia) ?? [];
    const conversao = CONVERSAO_MINIMA + (CONVERSAO_MAXIMA - CONVERSAO_MINIMA) * sorteio();
    const totalDoDia = Math.max(reservasDoDia.length, Math.round(reservasDoDia.length / conversao));
    const inicioDoDia = instanteLocal(dia, 0).getTime();

    // Quem reservou: trilha completa, antes do created_at e dentro do mesmo dia.
    for (const reserva of reservasDoDia) {
      const visitor = visitanteSintetico(sorteio);
      visitantes += 1;
      const criada = reserva.criadaEm.getTime();
      const em = (minutosAntes: number) => new Date(Math.max(criada - minutosAntes * MINUTO_MS, inicioDoDia + MINUTO_MS));
      const base = { visitor_id: visitor };
      const servico = reserva.servicoId;
      eventos.push({ ...base, kind: "page_view", service_id: null, step: null, occurred_at: em(40) });
      eventos.push({ ...base, kind: "step_view", service_id: servico, step: "profissional", occurred_at: em(35) });
      eventos.push({ ...base, kind: "service_click", service_id: servico, step: null, occurred_at: em(30) });
      eventos.push({ ...base, kind: "step_view", service_id: servico, step: "dia", occurred_at: em(25) });
      eventos.push({ ...base, kind: "step_view", service_id: servico, step: "horario", occurred_at: em(20) });
      eventos.push({ ...base, kind: "step_view", service_id: servico, step: "dados", occurred_at: em(15) });
      eventos.push({ ...base, kind: "step_view", service_id: servico, step: "confirmado", occurred_at: em(1) });
    }

    // Quem não reservou: funil aninhado, às vezes para na página, às vezes vai mais fundo.
    for (let k = reservasDoDia.length; k < totalDoDia; k += 1) {
      const visitor = visitanteSintetico(sorteio);
      visitantes += 1;
      const hora = 9 + Math.floor(sorteio() * 12);
      const minuto = Math.floor(sorteio() * 60);
      const inicio = instanteLocal(dia, hora * 60 + minuto);
      const em = (minutosDepois: number) => new Date(inicio.getTime() + minutosDepois * MINUTO_MS);
      const base = { visitor_id: visitor };
      eventos.push({ ...base, kind: "page_view", service_id: null, step: null, occurred_at: inicio });

      if (sorteio() < 0.35) {
        const servico = servicoAleatorio();
        eventos.push({ ...base, kind: "service_click", service_id: servico, step: null, occurred_at: em(1) });
        eventos.push({ ...base, kind: "step_view", service_id: servico, step: "profissional", occurred_at: em(1) });
        if (sorteio() < 0.6) {
          eventos.push({ ...base, kind: "step_view", service_id: servico, step: "dia", occurred_at: em(2) });
          if (sorteio() < 0.35) {
            eventos.push({ ...base, kind: "step_view", service_id: servico, step: "horario", occurred_at: em(3) });
            if (sorteio() < 0.2) {
              eventos.push({ ...base, kind: "step_view", service_id: servico, step: "dados", occurred_at: em(4) });
            }
          }
        }
      }
      const links = [
        { kind: "whatsapp_click", chance: 0.05 },
        { kind: "instagram_click", chance: 0.02 },
        { kind: "map_click", chance: 0.03 },
        { kind: "share_click", chance: 0.02 },
      ];
      for (const link of links) {
        if (sorteio() < link.chance) {
          eventos.push({ ...base, kind: link.kind, service_id: null, step: null, occurred_at: em(5) });
        }
      }
    }
  }
  return { visitantes, eventos };
}
