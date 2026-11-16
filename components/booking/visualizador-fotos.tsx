"use client";

import Image from "next/image";
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { contador, direcaoDoDeslizar, indiceVizinho } from "@/lib/fotos/galeria";
import type { FotoDaGaleria } from "./galeria-servico";

/**
 * Visualização em tela cheia com `<dialog>` nativo (showModal: foco preso, fundo inerte, Esc fecha).
 * Teclas ← e →, botões com rótulo e deslizar no toque. Sem biblioteca externa. Quem abre e fecha
 * decide o índice (controlado pelo pai), e o foco volta para o botão de origem ao fechar.
 */
export function VisualizadorFotos({
  fotos,
  nomeServico,
  indice,
  onMudar,
  onFechar,
}: {
  fotos: FotoDaGaleria[];
  nomeServico: string;
  /** Foto aberta, ou null com a tela fechada. */
  indice: number | null;
  onMudar: (indice: number) => void;
  /** Chamado quando o diálogo fecha (botão, Esc ou o pai). */
  onFechar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const botaoFechar = useRef<HTMLButtonElement>(null);
  const inicioToque = useRef<number | null>(null);
  const aberto = indice !== null;
  const total = fotos.length;

  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (aberto && !el.open) {
      el.showModal();
      botaoFechar.current?.focus();
    }
    if (!aberto && el.open) el.close();
  }, [aberto]);

  const foto = indice === null ? undefined : fotos[indice];

  function andar(direcao: "anterior" | "proxima") {
    if (indice === null) return;
    onMudar(indiceVizinho(indice, total, direcao));
  }

  function aoTeclar(evento: KeyboardEvent<HTMLDialogElement>) {
    if (evento.key === "ArrowLeft") {
      evento.preventDefault();
      andar("anterior");
    } else if (evento.key === "ArrowRight") {
      evento.preventDefault();
      andar("proxima");
    }
  }

  function aoPressionar(evento: PointerEvent<HTMLDivElement>) {
    inicioToque.current = evento.clientX;
  }

  function aoSoltar(evento: PointerEvent<HTMLDivElement>) {
    if (inicioToque.current === null) return;
    const direcao = direcaoDoDeslizar(evento.clientX - inicioToque.current);
    inicioToque.current = null;
    if (direcao) andar(direcao);
  }

  return (
    <dialog
      ref={dialogo}
      onClose={onFechar}
      onKeyDown={aoTeclar}
      aria-label={`Fotos de ${nomeServico}`}
      className="m-0 h-dvh max-h-dvh w-screen max-w-none bg-neutral-950 p-0 text-white backdrop:bg-black/90 open:flex open:flex-col"
    >
      {foto && indice !== null && (
        <>
          <header className="flex items-center justify-between gap-3 px-4 py-3">
            <p className="text-sm font-medium tabular-nums" aria-live="polite">
              {contador(indice, total)}
            </p>
            <button
              ref={botaoFechar}
              type="button"
              onClick={() => dialogo.current?.close()}
              className="min-h-11 rounded-full bg-white/10 px-4 text-sm font-medium hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white"
            >
              Fechar
            </button>
          </header>

          <div
            className="flex min-h-0 flex-1 items-center justify-center px-4 touch-pan-y"
            onPointerDown={aoPressionar}
            onPointerUp={aoSoltar}
            onPointerCancel={() => (inicioToque.current = null)}
          >
            <Image
              key={foto.id}
              src={foto.url}
              alt={foto.alt ?? `Foto ${indice + 1} de ${nomeServico}`}
              width={foto.width}
              height={foto.height}
              unoptimized
              sizes="100vw"
              className="max-h-[70dvh] w-auto max-w-full object-contain"
            />
          </div>

          <footer className="flex flex-col gap-4 px-4 py-4">
            {foto.alt && <p className="text-center text-sm text-white/90">{foto.alt}</p>}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => andar("anterior")}
                disabled={indice === 0}
                className="min-h-12 rounded-2xl bg-white/10 text-sm font-semibold hover:bg-white/20 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-white"
              >
                ← Foto anterior
              </button>
              <button
                type="button"
                onClick={() => andar("proxima")}
                disabled={indice === total - 1}
                className="min-h-12 rounded-2xl bg-white/10 text-sm font-semibold hover:bg-white/20 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-white"
              >
                Próxima foto →
              </button>
            </div>
          </footer>
        </>
      )}
    </dialog>
  );
}
