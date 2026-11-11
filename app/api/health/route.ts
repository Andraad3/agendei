import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getSql } from "@/lib/db/client";

/**
 * Saúde do app, para o healthcheck do compose e para quem monitora de fora. Responde 200 `{ ok: true }`
 * se o banco responde a `select 1` dentro do prazo; 503 `{ ok: false }` caso contrário. Não expõe
 * versão, ambiente nem erro: quem chama não precisa saber por quê.
 */

const TIMEOUT_MS = 2_000;

export async function GET() {
  // Consulta o banco a cada chamada: nunca fica em cache nem é pré-renderizada no build.
  await connection();

  try {
    await comPrazo(getSql()`select 1`, TIMEOUT_MS);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}

/** Rejeita se a promise não resolver dentro de `ms`. */
function comPrazo<T>(promessa: PromiseLike<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, rejeitar) => {
    timer = setTimeout(() => rejeitar(new Error("prazo esgotado")), ms);
  });
  return Promise.race([Promise.resolve(promessa), prazo]).finally(() => clearTimeout(timer));
}
