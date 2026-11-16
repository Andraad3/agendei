"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { contador, indiceDoScroll } from "@/lib/fotos/galeria";
import { VisualizadorFotos } from "./visualizador-fotos";

/** Foto já pronta para a tela: URL do armazenamento e dimensões reais (sem salto de layout). */
export type FotoDaGaleria = {
  id: string;
  url: string;
  alt: string | null;
  width: number;
  height: number;
};

/**
 * Galeria do serviço escolhido (página pública). Faixa horizontal com scroll-snap; cada foto abre a
 * visualização em tela cheia. Só a primeira foto carrega de imediato; as outras são lazy.
 */
export function GaleriaServico({ fotos, nomeServico }: { fotos: FotoDaGaleria[]; nomeServico: string }) {
  const faixa = useRef<HTMLUListElement>(null);
  const botaoOrigem = useRef<HTMLButtonElement | null>(null);
  const [visivel, setVisivel] = useState(0);
  const [aberta, setAberta] = useState<number | null>(null);
  const total = fotos.length;

  function aoRolar() {
    const lista = faixa.current;
    if (!lista || lista.children.length === 0) return;
    const primeira = lista.children[0] as HTMLElement;
    const segunda = lista.children[1] as HTMLElement | undefined;
    // Passo entre um slide e o próximo (largura + espaçamento), para descobrir o slide visível.
    const passo = segunda ? segunda.offsetLeft - primeira.offsetLeft : primeira.offsetWidth;
    setVisivel(indiceDoScroll(lista.scrollLeft, passo, total));
  }

  function abrir(indice: number, botao: HTMLButtonElement) {
    botaoOrigem.current = botao;
    setAberta(indice);
  }

  // Ao fechar (Esc, botão ou o próprio diálogo), o foco volta para a foto que abriu a tela cheia.
  function fechar() {
    setAberta(null);
    botaoOrigem.current?.focus();
  }

  return (
    <section aria-label={`Fotos de ${nomeServico}`} className="flex flex-col gap-2">
      <ul
        ref={faixa}
        onScroll={aoRolar}
        className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 motion-safe:scroll-smooth"
      >
        {fotos.map((foto, indice) => (
          <li key={foto.id} className="shrink-0 snap-start">
            <button
              type="button"
              aria-label={`Ampliar foto ${indice + 1} de ${total}`}
              onClick={(evento) => abrir(indice, evento.currentTarget)}
              className="block overflow-hidden rounded-2xl ring-offset-2 focus-visible:ring-2 focus-visible:ring-[var(--accent,#2563eb)]"
            >
              <Image
                src={foto.url}
                alt={foto.alt ?? ""}
                width={foto.width}
                height={foto.height}
                unoptimized
                loading={indice === 0 ? "eager" : "lazy"}
                sizes="(min-width: 448px) 300px, 70vw"
                className="h-56 w-auto max-w-none"
              />
            </button>
          </li>
        ))}
      </ul>
      <p className="text-right text-xs font-medium tabular-nums text-subtle" aria-live="polite">
        {contador(visivel, total)}
      </p>
      <VisualizadorFotos
        fotos={fotos}
        nomeServico={nomeServico}
        indice={aberta}
        onMudar={setAberta}
        onFechar={fechar}
      />
    </section>
  );
}
