import { describe, expect, it } from "vitest";
import { criarRateLimiter } from "./rate-limit";

const MIN = 60_000;

function relogio(inicio = 1_000_000) {
  let t = inicio;
  return {
    agora: () => t,
    avancar: (ms: number) => {
      t += ms;
    },
  };
}

describe("criarRateLimiter", () => {
  it("deixa passar até o máximo e bloqueia a tentativa seguinte", () => {
    const r = criarRateLimiter({ max: 3, janelaMs: 15 * MIN, agora: relogio().agora });
    expect(r.tentar("a")).toEqual({ ok: true, restantes: 2 });
    expect(r.tentar("a")).toEqual({ ok: true, restantes: 1 });
    expect(r.tentar("a")).toEqual({ ok: true, restantes: 0 });
    expect(r.tentar("a")).toEqual({ ok: false, tentarEmMs: 15 * MIN });
  });

  it("libera a vaga quando a tentativa mais antiga sai da janela", () => {
    const t = relogio();
    const r = criarRateLimiter({ max: 2, janelaMs: 10 * MIN, agora: t.agora });
    r.tentar("a"); // t = 0
    t.avancar(4 * MIN);
    r.tentar("a"); // t = 4
    expect(r.tentar("a").ok).toBe(false);

    t.avancar(6 * MIN); // t = 10: a primeira sai da janela (10 - 10 = 0 não conta)
    expect(r.tentar("a")).toEqual({ ok: true, restantes: 0 });
  });

  it("informa quanto falta para a próxima vaga", () => {
    const t = relogio();
    const r = criarRateLimiter({ max: 1, janelaMs: 15 * MIN, agora: t.agora });
    r.tentar("a");
    t.avancar(5 * MIN);
    expect(r.tentar("a")).toEqual({ ok: false, tentarEmMs: 10 * MIN });
  });

  it("tentativa bloqueada não empurra a janela para longe", () => {
    const t = relogio();
    const r = criarRateLimiter({ max: 1, janelaMs: 10 * MIN, agora: t.agora });
    r.tentar("a"); // t = 0
    for (let i = 0; i < 19; i++) {
      t.avancar(30_000);
      r.tentar("a"); // bloqueadas até 9,5 min
    }
    t.avancar(30_000); // t = 10 min: a aceita em t = 0 já saiu da janela
    expect(r.tentar("a").ok).toBe(true);
  });

  it("chaves são independentes (IP e e-mail não se misturam)", () => {
    const r = criarRateLimiter({ max: 1, janelaMs: 15 * MIN, agora: relogio().agora });
    expect(r.tentar("ip:1.1.1.1").ok).toBe(true);
    expect(r.tentar("ip:1.1.1.1").ok).toBe(false);
    expect(r.tentar("ip:2.2.2.2").ok).toBe(true);
    expect(r.tentar("email:x@y.z").ok).toBe(true);
  });

  it("limpar zera a chave", () => {
    const r = criarRateLimiter({ max: 1, janelaMs: 15 * MIN, agora: relogio().agora });
    r.tentar("a");
    expect(r.tentar("a").ok).toBe(false);
    r.limpar("a");
    expect(r.tentar("a").ok).toBe(true);
  });

  it("varre chaves expiradas quando passa do limite de chaves", () => {
    const t = relogio();
    const r = criarRateLimiter({ max: 1, janelaMs: MIN, agora: t.agora, maxChaves: 2 });
    r.tentar("a");
    r.tentar("b");
    r.tentar("c");
    t.avancar(2 * MIN); // a, b e c expiraram
    // A varredura roda antes da conta: as chaves expiradas voltam zeradas.
    expect(r.tentar("a")).toEqual({ ok: true, restantes: 0 });
    expect(r.tentar("b")).toEqual({ ok: true, restantes: 0 });
  });

  it("rejeita configuração inválida", () => {
    expect(() => criarRateLimiter({ max: 0, janelaMs: MIN })).toThrow(RangeError);
    expect(() => criarRateLimiter({ max: 1.5, janelaMs: MIN })).toThrow(RangeError);
    expect(() => criarRateLimiter({ max: 1, janelaMs: 0 })).toThrow(RangeError);
  });
});
