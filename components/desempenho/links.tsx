import { AtSign, MapPin, MessageCircle, Share2 } from "lucide-react";
import { formatarInteiro } from "@/lib/analytics/formato";
import type { Links } from "@/lib/painel/desempenho";

/** Cliques nos links da página pública. Cada item tem o rótulo em texto, nunca só o ícone. */
export function Links({ links }: { links: Links }) {
  const itens = [
    { rotulo: "WhatsApp", valor: links.whatsapp, Icone: MessageCircle },
    { rotulo: "Instagram", valor: links.instagram, Icone: AtSign },
    { rotulo: "Mapa", valor: links.mapa, Icone: MapPin },
    { rotulo: "Compartilhar", valor: links.compartilhar, Icone: Share2 },
  ];
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Cliques nos links">
      {itens.map(({ rotulo, valor, Icone }) => (
        <li key={rotulo} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-hover text-muted">
            <Icone size={18} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-medium text-muted">{rotulo}</span>
            <span className="block text-lg font-semibold tabular-nums text-text">{formatarInteiro(valor)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
