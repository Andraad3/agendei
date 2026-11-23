"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "./button";

export type ItemDropdown = {
  rotulo: string;
  /** Ação do item. Sem `href`, vira um botão. */
  aoSelecionar?: () => void;
  href?: string;
  perigo?: boolean;
  desabilitado?: boolean;
  icone?: ReactNode;
  /** Com `href`: abre em outra aba. */
  externo?: boolean;
};

const ITEM = "flex min-h-11 w-full items-center gap-2 rounded-sm px-3 text-left text-sm sm:min-h-9";

/**
 * Menu de ações (padrão WAI-ARIA "menu button"): setas, Home, End, letra inicial, Esc e Tab.
 * O foco volta ao botão ao fechar. Para navegação do site use links comuns, não um menu.
 */
export function Dropdown({
  rotulo,
  itens,
  variant = "default",
  size = "md",
  alinhar = "inicio",
  "aria-label": ariaLabel,
  cabecalho,
}: {
  rotulo: ReactNode;
  itens: ItemDropdown[];
  variant?: ButtonVariant;
  size?: ButtonSize;
  alinhar?: "inicio" | "fim";
  /** Obrigatório quando o botão só tem ícone. */
  "aria-label"?: string;
  /** Texto fixo no topo do menu (ex.: o e-mail da conta). Não é um item: o foco não passa por ele. */
  cabecalho?: ReactNode;
}) {
  const idMenu = useId();
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const habilitados = () =>
    Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? []);

  function abrir(foco: "primeiro" | "ultimo") {
    setAberto(true);
    // O menu só existe depois do render: o foco é movido no próximo quadro.
    requestAnimationFrame(() => {
      const itensVivos = habilitados();
      (foco === "primeiro" ? itensVivos[0] : itensVivos[itensVivos.length - 1])?.focus();
    });
  }

  function fechar(devolverFoco: boolean) {
    setAberto(false);
    if (devolverFoco) botao.current?.focus();
  }

  useEffect(() => {
    if (!aberto) return;
    function fora(e: PointerEvent) {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    }
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberto]);

  function aoTeclarNoBotao(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      abrir("primeiro");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      abrir("ultimo");
    }
  }

  function aoTeclarNoMenu(e: KeyboardEvent<HTMLDivElement>) {
    const vivos = habilitados();
    const i = vivos.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") vivos[(i + 1) % vivos.length]?.focus();
    else if (e.key === "ArrowUp") vivos[(i - 1 + vivos.length) % vivos.length]?.focus();
    else if (e.key === "Home") vivos[0]?.focus();
    else if (e.key === "End") vivos[vivos.length - 1]?.focus();
    else if (e.key === "Escape") fechar(true);
    else if (e.key === "Tab") setAberto(false);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const letra = e.key.toLocaleLowerCase("pt-BR");
      const ordem = [...vivos.slice(i + 1), ...vivos.slice(0, i + 1)];
      ordem.find((el) => el.textContent?.trim().toLocaleLowerCase("pt-BR").startsWith(letra))?.focus();
      return;
    } else return;
    e.preventDefault();
  }

  return (
    <div ref={raiz} className="relative inline-block">
      <Button
        ref={botao}
        type="button"
        variant={variant}
        size={size}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={aberto ? idMenu : undefined}
        onClick={() => (aberto ? fechar(false) : abrir("primeiro"))}
        onKeyDown={aoTeclarNoBotao}
      >
        {rotulo}
      </Button>
      {aberto && (
        <div
          ref={menu}
          id={idMenu}
          role="menu"
          aria-label={ariaLabel}
          onKeyDown={aoTeclarNoMenu}
          className={`absolute z-(--z-gaveta) mt-1 min-w-48 rounded-lg border border-border bg-surface p-1 shadow-lg motion-safe:animate-entrada ${alinhar === "fim" ? "right-0" : "left-0"}`}
        >
          {cabecalho && <div role="presentation" className="border-b border-border px-3 pb-2 pt-1.5 mb-1">{cabecalho}</div>}
          {itens.map((item) => {
            const classe = `${ITEM} ${item.perigo ? "text-danger hover:bg-danger-bg" : "text-text hover:bg-hover"} aria-disabled:cursor-not-allowed aria-disabled:opacity-60`;
            const conteudo = (
              <>
                {item.icone}
                {item.rotulo}
              </>
            );
            if (item.href && !item.desabilitado) {
              return (
                <Link
                  key={item.rotulo}
                  href={item.href}
                  role="menuitem"
                  tabIndex={-1}
                  className={classe}
                  onClick={() => setAberto(false)}
                  {...(item.externo ? { target: "_blank", rel: "noreferrer" } : {})}
                >
                  {conteudo}
                </Link>
              );
            }
            return (
              <button
                key={item.rotulo}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-disabled={item.desabilitado || undefined}
                className={classe}
                onClick={() => {
                  if (item.desabilitado) return;
                  fechar(true);
                  item.aoSelecionar?.();
                }}
              >
                {conteudo}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
