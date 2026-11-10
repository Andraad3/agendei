"use client";

import { useState } from "react";
import { CARTAO } from "@/components/booking/estilos";

const BOTAO_PERIGO =
  "inline-flex min-h-14 w-full items-center justify-center rounded-2xl bg-red-700 px-6 text-lg font-semibold text-white transition active:scale-[.98] hover:bg-red-800";

/**
 * Cancelamento em dois passos, na própria página (sem `window.confirm`): o primeiro clique
 * só mostra a pergunta; o segundo, dentro dela, envia a Server Action.
 */
export function CancelarReserva({ acao }: { acao: (form: FormData) => Promise<void> }) {
  const [confirmando, setConfirmando] = useState(false);

  if (!confirmando) {
    return (
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        className="inline-flex min-h-14 w-full items-center justify-center rounded-2xl border border-red-300 bg-white px-6 text-lg font-semibold text-red-700 transition active:scale-[.98] hover:bg-red-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-300"
      >
        Cancelar reserva
      </button>
    );
  }

  return (
    <section className={`${CARTAO} space-y-4`} aria-labelledby="titulo-cancelamento">
      <h2 id="titulo-cancelamento" className="text-lg font-semibold">
        Cancelar esta reserva?
      </h2>
      <p className="text-base text-zinc-600 dark:text-zinc-400">
        O horário fica livre para outros clientes. Essa ação não pode ser desfeita pelo link.
      </p>
      <form action={acao} className="space-y-3">
        <button type="submit" className={BOTAO_PERIGO}>
          Sim, cancelar reserva
        </button>
      </form>
      <button
        type="button"
        onClick={() => setConfirmando(false)}
        className="block w-full text-center text-base text-zinc-600 underline dark:text-zinc-400"
      >
        Não, manter a reserva
      </button>
    </section>
  );
}
