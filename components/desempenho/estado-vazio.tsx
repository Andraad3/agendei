"use client";

import { useState, useSyncExternalStore } from "react";
import { Copy, Link2 } from "lucide-react";
import { Button, Card } from "@/components/ui";

/**
 * Sem visitas nem reservas no período: explica e entrega o link da página para divulgar. O endereço
 * completo só aparece depois de montar (no servidor não há origem); o botão copia o link.
 */
export function EstadoVazio({ caminho }: { caminho: string }) {
  const [mensagem, setMensagem] = useState<string | null>(null);
  // Origem só existe no navegador: no servidor (e na hidratação) vale o caminho relativo.
  const origem = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
  const link = origem ? `${origem}${caminho}` : caminho;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setMensagem("Link copiado.");
    } catch {
      setMensagem("Não foi possível copiar. Selecione o endereço e copie manualmente.");
    }
  }

  return (
    <Card className="flex flex-col items-start gap-4">
      <span className="grid size-11 place-items-center rounded-lg bg-blue-soft text-blue-strong">
        <Link2 size={20} aria-hidden="true" />
      </span>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Ainda não há visitas nem reservas neste período</h2>
        <p className="text-sm text-muted">
          Divulgue o link da sua página nas redes e no WhatsApp. Assim que as pessoas acessarem, os números aparecem aqui.
        </p>
      </div>
      <p className="w-full min-w-0 break-all rounded-md border border-border bg-page px-3 py-2 font-mono text-sm">{link}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={copiar}>
          <Copy size={16} aria-hidden="true" />
          Copiar link
        </Button>
        <span role="status" className="text-sm text-muted">{mensagem ?? ""}</span>
      </div>
    </Card>
  );
}
