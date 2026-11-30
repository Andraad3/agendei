"use client";

import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Alert } from "./alert";
import { Button } from "./button";

const LARGURAS = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-2xl" } as const;

/**
 * Janela modal sobre o `<dialog>` nativo: o navegador cuida do foco preso, do Esc, do `inert` do
 * resto da página e de devolver o foco a quem abriu. Clicar fora fecha. O elemento marcado com
 * `data-autofocus` recebe o foco ao abrir (por padrão, o primeiro campo ou botão).
 */
export function Dialog({
  open,
  onClose,
  titulo,
  descricao,
  children,
  rodape,
  tamanho = "md",
  bloqueado = false,
  comFechar = false,
}: {
  open: boolean;
  onClose: () => void;
  titulo: string;
  descricao?: string;
  children?: ReactNode;
  rodape?: ReactNode;
  tamanho?: keyof typeof LARGURAS;
  /** Com uma ação em andamento: Esc e clique fora não fecham. */
  bloqueado?: boolean;
  /**
   * Botão X no cabeçalho, que chama `onClose`. Para diálogos sem outro "Fechar" no rodapé: a ação
   * de fechar fica num lugar só (o X, o Esc e o "Cancelar" do formulário são o mesmo `onClose`).
   */
  comFechar?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const idDescricao = useId();

  useLayoutEffect(() => {
    const dialogo = ref.current;
    // Fecha antes de sair do DOM para o navegador devolver o foco ao acionador.
    return () => {
      if (dialogo?.open) dialogo.close();
    };
  }, []);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (open && !dialogo.open) {
      dialogo.showModal();
      dialogo.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    } else if (!open && dialogo.open) {
      dialogo.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      aria-describedby={descricao ? idDescricao : undefined}
      // Esc cancela o dialog nativo: com a janela bloqueada, o cancelamento é barrado aqui.
      onCancel={(e) => {
        if (e.target === e.currentTarget && bloqueado) e.preventDefault();
      }}
      // Esc e `close()` disparam este evento: só avisa o pai quando ainda achava que estava aberto.
      onClose={(e) => {
        if (e.target === e.currentTarget && open) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !bloqueado) onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] ${LARGURAS[tamanho]} rounded-2xl border border-border bg-surface p-0 text-text shadow-xl backdrop:bg-black/50 motion-safe:open:animate-entrada`}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={idTitulo} className="wrap-anywhere text-lg font-semibold">{titulo}</h2>
            {descricao && <p id={idDescricao} className="wrap-anywhere text-sm text-muted">{descricao}</p>}
          </div>
          {comFechar && (
            <Button variant="subtle" size="icon" aria-label="Fechar" onClick={onClose} disabled={bloqueado} className="-mr-2 -mt-2 shrink-0">
              <X size={18} aria-hidden="true" />
            </Button>
          )}
        </div>
        {children}
        {rodape && <div className="flex flex-wrap justify-end gap-2">{rodape}</div>}
      </div>
    </dialog>
  );
}

/** Confirmação de uma ação. Em ação destrutiva o foco começa em "Cancelar". */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  titulo,
  descricao,
  confirmarRotulo = "Confirmar",
  cancelarRotulo = "Cancelar",
  perigo = false,
  pendente = false,
  erro,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  titulo: string;
  descricao?: string;
  confirmarRotulo?: string;
  cancelarRotulo?: string;
  perigo?: boolean;
  pendente?: boolean;
  erro?: string;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      titulo={titulo}
      descricao={descricao}
      tamanho="sm"
      bloqueado={pendente}
      rodape={
        <>
          <Button variant="default" onClick={onClose} disabled={pendente} data-autofocus={perigo ? "" : undefined}>
            {cancelarRotulo}
          </Button>
          <Button
            variant={perigo ? "danger" : "primary"}
            onClick={onConfirm}
            loading={pendente}
            data-autofocus={perigo ? undefined : ""}
          >
            {confirmarRotulo}
          </Button>
        </>
      }
    >
      {erro && <Alert tone="danger" inline>{erro}</Alert>}
    </Dialog>
  );
}
