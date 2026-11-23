"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { BOTAO_COMPARTILHAR } from "./estilos";

/**
 * Compartilhar a página pública. Usa a Web Share API quando existe; senão copia o link e avisa
 * "Link copiado" num role="status". Cancelar o menu de compartilhar não é erro.
 */
export function BotaoCompartilhar({ titulo, comBanner }: { titulo: string; comBanner: boolean }) {
  const [mensagem, setMensagem] = useState<string | null>(null);

  async function compartilhar() {
    const url = window.location.href;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: titulo, url });
        return;
      } catch (erro) {
        if (erro instanceof DOMException && erro.name === "AbortError") return;
        // Outro erro: cai para a cópia do link.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMensagem("Link copiado");
    } catch {
      setMensagem("Não foi possível copiar o link.");
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={compartilhar} className={BOTAO_COMPARTILHAR} data-evento="share_click">
        <Share2 aria-hidden="true" className="size-4" />
        Compartilhar
      </button>
      <p role="status" className={`min-h-4 text-xs font-medium ${comBanner ? "text-white drop-shadow-sm" : "text-[var(--negocio-texto)]"}`}>
        {mensagem}
      </p>
    </div>
  );
}
