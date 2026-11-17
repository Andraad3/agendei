"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { corpoDoEvento, eventoDoClique } from "@/lib/analytics/cliente";
import { passoDaReserva } from "@/lib/analytics/passos";

/**
 * Rastreador da página pública (E5). Não grava nada no navegador: sem cookie, sem localStorage.
 *
 *   - page_view ao abrir a página (e quando o caminho muda);
 *   - step_view ao mudar de passo, lido da URL (serviço, profissional, dia, horário);
 *   - cliques com `data-evento` (serviço, WhatsApp, Instagram, mapa, compartilhar), por delegação.
 *
 * O envio usa sendBeacon (sobrevive à navegação) e, se o navegador não aceitar, fetch com keepalive.
 * Quem recebe é POST /api/eventos, que responde 204 sempre. Falha de envio é ignorada.
 */
export function RastreadorDeVisitas({ slug }: { slug: string }) {
  const caminho = usePathname();
  const parametros = useSearchParams();
  const passo = passoDaReserva(caminho, {
    servico: parametros.get("servico"),
    profissional: parametros.get("profissional"),
    dia: parametros.get("dia"),
    inicio: parametros.get("inicio"),
  });

  const ultimaPagina = useRef<string | null>(null);
  const ultimoPasso = useRef<string | null>(null);

  useEffect(() => {
    if (ultimaPagina.current === caminho) return;
    ultimaPagina.current = caminho;
    enviar({ slug, kind: "page_view" });
  }, [caminho, slug]);

  useEffect(() => {
    if (!passo) return;
    const chave = `${caminho}|${passo}`;
    if (ultimoPasso.current === chave) return;
    ultimoPasso.current = chave;
    enviar({ slug, kind: "step_view", step: passo });
  }, [caminho, passo, slug]);

  useEffect(() => {
    function aoClicar(evento: MouseEvent) {
      const alvo = evento.target;
      if (!(alvo instanceof Element)) return;
      const marcado = alvo.closest<HTMLElement>("[data-evento]");
      if (!marcado) return;
      const clique = eventoDoClique({ evento: marcado.dataset.evento, servico: marcado.dataset.servico });
      if (!clique) return;
      enviar({ slug, kind: clique.kind, serviceId: clique.serviceId });
    }
    document.addEventListener("click", aoClicar);
    return () => document.removeEventListener("click", aoClicar);
  }, [slug]);

  return null;
}

/** Envia um evento. Sem cookie, sem storage; falha de rede não aparece para quem navega. */
function enviar(evento: { slug: string; kind: string; serviceId?: string; step?: string }) {
  const corpo = corpoDoEvento(evento);
  try {
    const blob = new Blob([corpo], { type: "application/json" });
    if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/eventos", blob)) return;
    void fetch("/api/eventos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: corpo,
      keepalive: true,
      credentials: "omit",
    }).catch(() => {});
  } catch {
    // Sem rede ou navegador antigo: perder um evento não pode quebrar a página.
  }
}
