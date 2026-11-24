"use client";

import { useEffect } from "react";
import { Alert, Button, PageHeader } from "@/components/ui";

/** Falha ao carregar os números: avisa, deixa tentar de novo e não derruba o resto do painel. */
export default function ErroDoDesempenho({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="flex flex-col gap-5">
      <PageHeader title="Desempenho" description="Visitas, reservas e receita da sua página pública." />
      <Alert tone="danger" titulo="Não conseguimos carregar os números agora." icone>
        Seus dados continuam guardados. Tente de novo em instantes.
        <div className="mt-3">
          <Button type="button" variant="default" onClick={() => retry()}>Tentar de novo</Button>
        </div>
      </Alert>
    </section>
  );
}
