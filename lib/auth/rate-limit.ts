/**
 * Limite de tentativas em memória (login e cadastro). Função pura: o relógio é injetado.
 *
 * Escopo: é por PROCESSO. Cada instância do app tem o seu contador; reiniciar o processo zera
 * tudo. Isso basta para o compose de produção (um container `app`). Se o app passar a rodar em
 * várias réplicas, o limite vira "por réplica" e a solução é mover o contador para o Postgres.
 *
 * Algoritmo: janela deslizante. Cada chave guarda os instantes das tentativas aceitas; uma
 * tentativa passa se houver menos de `max` delas nos últimos `janelaMs`. Tentativa bloqueada
 * não entra na conta (quem insiste não empurra a própria janela para longe).
 */

export type ResultadoTentativa =
  | { ok: true; restantes: number }
  | { ok: false; tentarEmMs: number };

export type RateLimiter = {
  /** Registra uma tentativa para a chave e diz se ela pode passar. */
  tentar(chave: string): ResultadoTentativa;
  /** Esquece a chave (ex.: depois de um login bem-sucedido). */
  limpar(chave: string): void;
};

export type OpcoesRateLimiter = {
  /** Quantas tentativas cabem na janela. */
  max: number;
  /** Tamanho da janela, em ms. */
  janelaMs: number;
  /** Relógio em ms (padrão: Date.now). Injetado nos testes. */
  agora?: () => number;
  /** Acima disso, chaves expiradas são varridas (evita crescimento sem limite). */
  maxChaves?: number;
};

export function criarRateLimiter(opcoes: OpcoesRateLimiter): RateLimiter {
  const { max, janelaMs } = opcoes;
  if (!Number.isInteger(max) || max < 1) throw new RangeError(`max inválido: ${max}`);
  if (!(janelaMs > 0)) throw new RangeError(`janelaMs inválido: ${janelaMs}`);

  const agora = opcoes.agora ?? Date.now;
  const maxChaves = opcoes.maxChaves ?? 10_000;
  const tentativas = new Map<string, number[]>();

  /** Mantém só os instantes dentro da janela; devolve a lista (vazia se nada sobrou). */
  function recentes(chave: string, momento: number): number[] {
    const lista = tentativas.get(chave);
    if (!lista) return [];
    const corte = momento - janelaMs;
    const vivas = lista.filter((t) => t > corte);
    if (vivas.length === 0) tentativas.delete(chave);
    else tentativas.set(chave, vivas);
    return vivas;
  }

  function varrer(momento: number) {
    if (tentativas.size <= maxChaves) return;
    for (const chave of [...tentativas.keys()]) recentes(chave, momento);
  }

  return {
    tentar(chave) {
      const momento = agora();
      varrer(momento);
      const vivas = recentes(chave, momento);
      if (vivas.length >= max) {
        // A tentativa mais antiga da janela libera a próxima vaga.
        return { ok: false, tentarEmMs: vivas[0] + janelaMs - momento };
      }
      vivas.push(momento);
      tentativas.set(chave, vivas);
      return { ok: true, restantes: max - vivas.length };
    },
    limpar(chave) {
      tentativas.delete(chave);
    },
  };
}
