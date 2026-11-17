"use client";

import { useSyncExternalStore } from "react";

/**
 * Instante atual para a agenda, atualizado a cada 30 s enquanto alguém ouve. Compartilhado: vários
 * cartões usam um só temporizador. Lido por useSyncExternalStore, então o render não chama
 * Date.now() (o que tornaria o render impuro). No servidor e na hidratação devolve null: nada
 * depende do relógio até o cliente assumir.
 */
const INTERVALO_MS = 30_000;

let agoraMs: number | null = null;
const ouvintes = new Set<() => void>();
let temporizador: ReturnType<typeof setInterval> | undefined;

function atualizar() {
  agoraMs = Date.now();
  for (const ouvinte of ouvintes) ouvinte();
}

function assinar(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  if (temporizador === undefined) {
    atualizar();
    temporizador = setInterval(atualizar, INTERVALO_MS);
  }
  return () => {
    ouvintes.delete(ouvinte);
    if (ouvintes.size === 0 && temporizador !== undefined) {
      clearInterval(temporizador);
      temporizador = undefined;
    }
  };
}

export function useAgora(): number | null {
  return useSyncExternalStore(assinar, () => agoraMs, () => null);
}
