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
      <Button type="button" variant="ticket-perigo" onClick={() => setConfirmando(true)} className="w-full">
        Cancelar reserva
      </Button>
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
        <Button type="submit" variant="danger" size="lg" className="w-full">
          Sim, cancelar reserva
        </Button>
      </form>
      <Button type="button" variant="subtle" onClick={() => setConfirmando(false)} className="w-full text-base underline">
        Não, manter a reserva
      </Button>
    </section>
  );
}
