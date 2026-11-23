"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { TONS, type Tom } from "./tons";

type OpcoesDoToast = {
  tone?: Tom;
  /** Milissegundos até sumir. 0 mantém até a pessoa fechar. Padrão: 5 s (erro: 8 s). */
  duracao?: number;
};
type ItemDoToast = OpcoesDoToast & { id: number; mensagem: string };

const Contexto = createContext<{ notificar: (mensagem: string, opcoes?: OpcoesDoToast) => number; dispensar: (id: number) => void } | null>(null);

/** Fila de avisos temporários. Monte uma vez no layout; depois use `useToast()`. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ItemDoToast[]>([]);
  const proximo = useRef(1);

  const dispensar = useCallback((id: number) => setItens((atual) => atual.filter((i) => i.id !== id)), []);
  const notificar = useCallback((mensagem: string, opcoes: OpcoesDoToast = {}) => {
    const id = proximo.current++;
    setItens((atual) => [...atual.slice(-3), { id, mensagem, ...opcoes }]);
    return id;
  }, []);
  const valor = useMemo(() => ({ notificar, dispensar }), [notificar, dispensar]);

  const erros = itens.filter((i) => i.tone === "danger");
  const demais = itens.filter((i) => i.tone !== "danger");
  return (
    <Contexto.Provider value={valor}>
      {children}
      {/* As duas regiões ficam sempre no DOM: leitores de tela só anunciam o que entra numa região já existente. Sem role, para não colidir com os `status`/`alert` das telas. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-(--z-toast) flex flex-col items-center gap-2 p-4 sm:items-end">
        <div aria-live="polite" className="flex w-full flex-col items-center gap-2 sm:items-end">
          {demais.map((i) => <Toast key={i.id} item={i} aoFechar={dispensar} />)}
        </div>
        <div aria-live="assertive" className="flex w-full flex-col items-center gap-2 sm:items-end">
          {erros.map((i) => <Toast key={i.id} item={i} aoFechar={dispensar} />)}
        </div>
      </div>
    </Contexto.Provider>
  );
}

export function useToast() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useToast precisa estar dentro de <ToastProvider>.");
  return ctx;
}

function Toast({ item, aoFechar }: { item: ItemDoToast; aoFechar: (id: number) => void }) {
  const tone = item.tone ?? "neutral";
  const duracao = item.duracao ?? (tone === "danger" ? 8000 : 5000);
  const [pausado, setPausado] = useState(false);

  // Pausa com o ponteiro ou o foco em cima (WCAG 2.2.1): dá tempo de ler e de chegar ao botão.
  useEffect(() => {
    if (duracao === 0 || pausado) return;
    const t = setTimeout(() => aoFechar(item.id), duracao);
    return () => clearTimeout(t);
  }, [duracao, pausado, aoFechar, item.id]);

  return (
    <div
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={() => setPausado(false)}
      className={`pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-lg border border-border-forte py-2 pl-3 pr-1 text-sm shadow-lg motion-safe:animate-entrada ${tone === "neutral" ? "bg-surface text-text" : TONS[tone].suave}`}
    >
      <p className="min-w-0 flex-1 py-2">{item.mensagem}</p>
      <button
        type="button"
        aria-label="Fechar aviso"
        onClick={() => aoFechar(item.id)}
        className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-black/10 sm:size-9"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
