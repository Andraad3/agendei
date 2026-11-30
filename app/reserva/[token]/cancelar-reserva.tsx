"use client";

import { useState, useTransition } from "react";
import { Button, ConfirmDialog } from "@/components/ui";

export function CancelarReserva({ acao }: { acao: () => Promise<void> }) {
  const [aberto, setAberto] = useState(false);
  const [pendente, iniciar] = useTransition();

  return (
    <>
      <Button type="button" variant="ticket-perigo" onClick={() => setAberto(true)}>
        Cancelar reserva
      </Button>
      <ConfirmDialog
        open={aberto}
        onClose={() => setAberto(false)}
        onConfirm={() => iniciar(async () => {
          try {
            await acao();
          } finally {
            setAberto(false);
          }
        })}
        pendente={pendente}
        titulo="Cancelar esta reserva?"
        descricao="O horário fica livre para outros clientes. Essa ação não pode ser desfeita pelo link."
        confirmarRotulo="Sim, cancelar reserva"
        cancelarRotulo="Não, manter a reserva"
        perigo
      />
    </>
  );
}
