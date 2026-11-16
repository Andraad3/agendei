/**
 * Regras puras da galeria de fotos dos serviços (E3). Sem banco, sem React: testadas em unidade.
 * Importável no navegador (sem postgres): as constantes de limite vêm daqui.
 */

/** Limite de fotos por serviço. Também no banco (trigger, migration 0011). */
export const MAX_FOTOS_POR_SERVICO = 6;
/** Texto alternativo: até 120 caracteres (check na tabela). */
export const MAX_TEXTO_ALTERNATIVO = 120;

/** Foto como a página pública recebe (colunas liberadas para o anon). */
export type FotoPublica = {
  id: string;
  service_id: string;
  key: string;
  alt: string | null;
  position: number;
  width: number;
  height: number;
};

/** Agrupa as fotos por serviço, mantendo a ordem de `position` dentro de cada grupo. */
export function agruparFotosPorServico<T extends { service_id: string; position: number }>(
  fotos: readonly T[],
): Map<string, T[]> {
  const grupos = new Map<string, T[]>();
  for (const foto of [...fotos].sort((a, b) => a.position - b.position)) {
    const grupo = grupos.get(foto.service_id);
    if (grupo) grupo.push(foto);
    else grupos.set(foto.service_id, [foto]);
  }
  return grupos;
}

/** Índice da foto visível num carrossel com scroll-snap (arredonda para o slide mais próximo). */
export function indiceDoScroll(deslocamento: number, larguraSlide: number, total: number): number {
  if (larguraSlide <= 0 || total <= 0) return 0;
  const indice = Math.round(deslocamento / larguraSlide);
  return Math.min(Math.max(indice, 0), total - 1);
}

/** Próximo índice ao andar com as setas ou o toque. Não dá a volta: para no começo e no fim. */
export function indiceVizinho(atual: number, total: number, direcao: "anterior" | "proxima"): number {
  if (total <= 0) return 0;
  const alvo = direcao === "anterior" ? atual - 1 : atual + 1;
  return Math.min(Math.max(alvo, 0), total - 1);
}

/** Texto do contador "2 / 4". */
export function contador(atual: number, total: number): string {
  return `${atual + 1} / ${total}`;
}

/** Gesto de toque: deslocamento horizontal mínimo (em px) para contar como troca de foto. */
export const LIMIAR_DESLIZAR_PX = 40;

/** Direção do deslizar a partir do deslocamento horizontal do toque, ou null se foi curto demais. */
export function direcaoDoDeslizar(deltaX: number): "anterior" | "proxima" | null {
  if (Math.abs(deltaX) < LIMIAR_DESLIZAR_PX) return null;
  return deltaX < 0 ? "proxima" : "anterior";
}
