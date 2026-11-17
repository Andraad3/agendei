/**
 * Funil da reserva: visitantes → escolheram serviço → escolheram horário → reservaram.
 * Função pura. Cada etapa é uma contagem; o percentual é sobre a primeira etapa.
 */

export type ContagensDoFunil = {
  visitantes: number;
  escolheramServico: number;
  escolheramHorario: number;
  reservaram: number;
};

export type EtapaDoFunil = {
  id: "visitantes" | "servico" | "horario" | "reservaram";
  rotulo: string;
  valor: number;
  /** Fração sobre a primeira etapa. Null quando a primeira etapa é 0 (sem base). */
  fracao: number | null;
};

export function etapasDoFunil(contagens: ContagensDoFunil): EtapaDoFunil[] {
  const base = contagens.visitantes;
  const fracao = (valor: number) => (base > 0 ? valor / base : null);
  return [
    { id: "visitantes", rotulo: "Visitantes", valor: contagens.visitantes, fracao: fracao(contagens.visitantes) },
    { id: "servico", rotulo: "Escolheram serviço", valor: contagens.escolheramServico, fracao: fracao(contagens.escolheramServico) },
    { id: "horario", rotulo: "Escolheram horário", valor: contagens.escolheramHorario, fracao: fracao(contagens.escolheramHorario) },
    { id: "reservaram", rotulo: "Reservaram", valor: contagens.reservaram, fracao: fracao(contagens.reservaram) },
  ];
}

/** Largura da barra de uma etapa (0 a 100), em relação à primeira. Sem base, barras zeradas. */
export function larguraDaBarra(etapa: EtapaDoFunil): number {
  if (etapa.fracao === null) return 0;
  return Math.min(100, Math.max(0, etapa.fracao * 100));
}
