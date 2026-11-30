"use client";

import Image from "next/image";
import { useActionState, useId, useState, useTransition, type ChangeEvent } from "react";
import { ImagePlus, MoveLeft, MoveRight, Trash2 } from "lucide-react";
import { MAX_FOTOS_POR_SERVICO, MAX_TEXTO_ALTERNATIVO } from "@/lib/fotos/galeria";
import { idleState, type ActionState } from "@/lib/validation/common";
import { Alert, Button, ConfirmDialog, Textarea, botaoClasse, useToast } from "@/components/ui";
import {
  enviarFotoDoServico,
  excluirFotoDoServico,
  reordenarFotoDoServico,
  salvarTextoAlternativo,
} from "./fotos-actions";

export type FotoDoPainel = {
  id: string;
  alt: string | null;
  position: number;
  width: number;
  height: number;
  url: string;
};

const TIPOS_ACEITOS = "image/jpeg,image/png,image/webp";
const TAMANHO_MAXIMO_BYTES = 5 * 1024 * 1024;
const MENSAGEM_FORMATO = "Envie uma imagem JPG, PNG ou WebP de até 5 MB.";

/**
 * Fotos de um serviço (E3): envio em sequência (uma foto por requisição, com progresso), ordem por
 * botões com rótulo (sem arrastar), texto alternativo e remoção com confirmação na própria tela.
 * Quem valida de verdade é o servidor (conteúdo do arquivo); aqui só se evita subir o que já sei que não serve.
 */
export function FotosServico({ servicoId, fotos }: { servicoId: string; fotos: FotoDoPainel[] }) {
  const id = useId();
  const { notificar } = useToast();
  const [enviando, iniciarEnvio] = useTransition();
  const [progresso, setProgresso] = useState<{ atual: number; total: number } | null>(null);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [fotoParaExcluir, setFotoParaExcluir] = useState<string | null>(null);

  const [estadoEdicao, editar, editando] = useActionState<ActionState, FormData>(async (anterior, dados) => {
    const acao = dados.has("direcao") ? reordenarFotoDoServico : salvarTextoAlternativo;
    setErroEnvio(null);
    const resultado = await acao(anterior, dados);
    if (resultado.ok && resultado.message) notificar(resultado.message, { tone: "success" });
    return resultado;
  }, idleState);
  const [excluindo, excluir] = useTransition();
  const [erroRemocao, setErroRemocao] = useState<string>();

  const restantes = MAX_FOTOS_POR_SERVICO - fotos.length;
  const cheio = restantes <= 0;
  const ocupado = enviando || editando || excluindo;
  const erro = erroEnvio ?? (!estadoEdicao.ok ? estadoEdicao.message : undefined);

  function aoEscolher(evento: ChangeEvent<HTMLInputElement>) {
    // Copia a lista antes de limpar o input (limpar é o que permite escolher o mesmo arquivo de novo).
    const escolhidos = Array.from(evento.target.files ?? []);
    evento.target.value = "";
    setErroEnvio(null);
    if (escolhidos.length === 0) return;

    if (escolhidos.length > restantes) {
      setErroEnvio(
        restantes === 1 ? "Cabe mais 1 foto neste serviço." : `Cabem mais ${restantes} fotos neste serviço.`,
      );
      return;
    }
    if (escolhidos.some((arquivo) => arquivo.size === 0 || arquivo.size > TAMANHO_MAXIMO_BYTES)) {
      setErroEnvio(MENSAGEM_FORMATO);
      return;
    }

    iniciarEnvio(async () => {
      let enviadas = 0;
      for (const [indice, arquivo] of escolhidos.entries()) {
        setProgresso({ atual: indice + 1, total: escolhidos.length });
        const dados = new FormData();
        dados.set("serviceId", servicoId);
        dados.set("foto", arquivo);
        const resultado = await enviarFotoDoServico({ ok: false }, dados);
        if (!resultado.ok) {
          setErroEnvio(resultado.message ?? MENSAGEM_FORMATO);
          break;
        }
        enviadas++;
      }
      setProgresso(null);
      if (enviadas > 0) notificar(enviadas === 1 ? "Foto adicionada." : `${enviadas} fotos adicionadas.`, { tone: "success" });
    });
  }

  return (
    <section aria-labelledby={`${id}-titulo`} aria-busy={ocupado} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`${id}-titulo`} className="text-sm font-semibold">Fotos</h3>
        <p className="text-sm text-muted">{fotos.length} de {MAX_FOTOS_POR_SERVICO}</p>
      </div>
      <p id={`${id}-dica`} className="text-xs text-muted">
        JPG, PNG ou WebP, até 5 MB cada. As fotos aparecem na página de reservas, na ordem abaixo.
      </p>

      {fotos.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2" aria-label="Fotos do serviço">
          {fotos.map((foto, indice) => (
            <li key={foto.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted">Foto {indice + 1} de {fotos.length}</p>
              </div>
              <Image
                src={foto.url}
                alt={foto.alt ?? `Foto ${indice + 1} do serviço`}
                width={foto.width}
                height={foto.height}
                unoptimized
                sizes="(min-width: 640px) 200px, 45vw"
                className="h-28 w-full rounded-md object-cover"
              />

              <form action={editar} className="flex flex-col gap-2">
                <input type="hidden" name="fotoId" value={foto.id} />
                <Button variant="default" size="sm"
                  type="submit"
                  name="direcao"
                  value="anterior"
                  disabled={indice === 0 || ocupado}
                >
                  <MoveLeft size={14} aria-hidden="true" />
                  Mover para a esquerda
                </Button>
                <Button variant="default" size="sm"
                  type="submit"
                  name="direcao"
                  value="proxima"
                  disabled={indice === fotos.length - 1 || ocupado}
                >
                  <MoveRight size={14} aria-hidden="true" />
                  Mover para a direita
                </Button>
              </form>

              <form action={editar} className="flex flex-col gap-1.5">
                <input type="hidden" name="fotoId" value={foto.id} />
                <label htmlFor={`${id}-alt-${foto.id}`} className="text-xs font-medium">
                  Texto alternativo
                </label>
                <Textarea
                  id={`${id}-alt-${foto.id}`}
                  name="alt"
                  rows={2}
                  maxLength={MAX_TEXTO_ALTERNATIVO}
                  defaultValue={foto.alt ?? ""}
                  placeholder="Descreva a foto para quem usa leitor de tela"
                  disabled={ocupado}
                />
                <Button variant="default" size="sm" type="submit" disabled={ocupado}>
                  Salvar texto
                </Button>
              </form>

              <Button
                variant="danger-ghost"
                size="sm"
                type="button"
                onClick={() => {
                  setErroRemocao(undefined);
                  setFotoParaExcluir(foto.id);
                }}
                disabled={ocupado}
              >
                <Trash2 size={14} aria-hidden="true" />
                Remover foto
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nenhuma foto ainda. Sem fotos, a página mostra o ícone do serviço.</p>
      )}

      <div className="flex flex-col gap-2">
        <input
          id={`${id}-arquivos`}
          type="file"
          name="foto"
          accept={TIPOS_ACEITOS}
          multiple
          onChange={aoEscolher}
          disabled={cheio || ocupado}
          aria-describedby={`${id}-dica`}
          className="peer sr-only"
        />
        <label
          htmlFor={`${id}-arquivos`}
          aria-disabled={cheio || ocupado}
          className={botaoClasse({ className: `w-fit cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--cor-foco)] ${cheio || ocupado ? "pointer-events-none opacity-50" : ""}` })}
        >
          <ImagePlus size={16} aria-hidden="true" />
          Adicionar fotos
        </label>
        {cheio && (
          <p className="text-xs text-muted">Limite de {MAX_FOTOS_POR_SERVICO} fotos atingido. Remova uma para adicionar outra.</p>
        )}
        {enviando && progresso && (
          <p role="status" className="text-sm text-muted">
            Enviando foto {progresso.atual} de {progresso.total}…
          </p>
        )}
      </div>

      {erro && <Alert tone="danger" inline>{erro}</Alert>}
      {editando && <p role="status" className="text-sm text-muted">Salvando…</p>}
      <ConfirmDialog
        open={fotoParaExcluir !== null}
        onClose={() => setFotoParaExcluir(null)}
        titulo="Remover esta foto?"
        descricao="Ela sai da página de reservas."
        confirmarRotulo={excluindo ? "Removendo…" : "Sim, remover"}
        pendente={excluindo}
        perigo
        erro={erroRemocao}
        onConfirm={() => excluir(async () => {
          if (!fotoParaExcluir) return;
          const dados = new FormData();
          dados.set("fotoId", fotoParaExcluir);
          const resultado = await excluirFotoDoServico(idleState, dados);
          if (resultado.ok) {
            setFotoParaExcluir(null);
            notificar(resultado.message ?? "Foto removida.", { tone: "success" });
          } else {
            setErroRemocao(resultado.message);
          }
        })}
      />
    </section>
  );
}
