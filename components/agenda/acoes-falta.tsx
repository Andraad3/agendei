"use client";

import { useState, useTransition } from "react";
import { desfazerFaltaDaReserva, marcarFaltaDaReserva, type ResultadoAcaoFalta } from "@/app/painel/agenda/actions";
import { Button } from "@/components/ui";

/**
 * Ações de falta num cartão da agenda do dono. "Marcar falta" vale para reserva confirmada que já
 * começou; "Desfazer falta" para reserva com falta. A lista se atualiza pelo tempo real (o UPDATE
 * da reserva chega pelo SSE), então o botão só mostra o resultado da ação.
 */
export function AcoesFalta({ reservaId, status, cliente }: { reservaId: string; status: "confirmed" | "no_show"; cliente: string }) {
  const [pendente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ResultadoAcaoFalta | null>(null);

  function executar() {
    iniciar(async () => {
      const r = status === "confirmed" ? await marcarFaltaDaReserva(reservaId) : await desfazerFaltaDaReserva(reservaId);
      setResultado(r);
    });
  }

  const rotulo = status === "confirmed" ? "Marcar falta" : "Desfazer falta";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant={status === "confirmed" ? "default" : "subtle"}
        onClick={executar}
        disabled={pendente}
        aria-label={`${rotulo}: ${cliente}`}
      >
        {pendente ? "Salvando…" : rotulo}
      </Button>
      <span role="status" className={`text-xs ${resultado?.ok === false ? "text-danger" : "text-muted"}`}>
        {resultado?.message ?? ""}
      </span>
    </div>
  );
}
