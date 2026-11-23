"use client";

import { useState } from "react";
import { CARTAO } from "@/components/booking/estilos";
import { Button } from "@/components/ui";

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
        className="inline-flex min-h-14 w-full items-center justify-center rounded-2xl border border-danger bg-surface px-6 text-lg font-semibold text-danger transition active:scale-[.98] hover:bg-danger-bg"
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
      <p className="text-base text-muted">
        O horário fica livre para outros clientes. Essa ação não pode ser desfeita pelo link.
      </p>
      <form action={acao} className="space-y-3">
        <Button type="submit" variant="danger" className="min-h-14 w-full rounded-2xl text-lg">
          Sim, cancelar reserva
        </Button>
      </form>
      <button
        type="button"
        onClick={() => setConfirmando(false)}
        className="block w-full text-center text-base text-muted underline"
      >
        Não, manter a reserva
      </button>
    </section>
  );
}
