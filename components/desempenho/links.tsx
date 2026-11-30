import { AtSign, MapPin, MessageCircle, Share2 } from "lucide-react";
import { DataTable, type ColunaDaTabela } from "@/components/ui";
import { formatarInteiro } from "@/lib/analytics/formato";
import type { Links } from "@/lib/painel/desempenho";

const ITENS = [
  { chave: "whatsapp", rotulo: "WhatsApp", Icone: MessageCircle },
  { chave: "instagram", rotulo: "Instagram", Icone: AtSign },
  { chave: "mapa", rotulo: "Mapa", Icone: MapPin },
  { chave: "compartilhar", rotulo: "Compartilhar", Icone: Share2 },
] as const;

type Linha = (typeof ITENS)[number] & { valor: number };

const COLUNAS: ColunaDaTabela<Linha>[] = [
  {
    id: "link",
    cabecalho: "Link",
    principal: true,
    celula: ({ rotulo, Icone }) => (
      <span className="inline-flex items-center gap-2">
        <Icone size={16} aria-hidden="true" className="shrink-0 text-muted" />
        {rotulo}
      </span>
    ),
  },
  {
    id: "cliques",
    cabecalho: "Cliques",
    alinhar: "direita",
    celula: ({ valor }) => formatarInteiro(valor),
  },
];

export function Links({ links }: { links: Links }) {
  return (
    <DataTable
      legenda="Cliques nos links"
      colunas={COLUNAS}
      linhas={ITENS.map((item) => ({ ...item, valor: links[item.chave] }))}
      chave={(linha) => linha.chave}
    />
  );
}
