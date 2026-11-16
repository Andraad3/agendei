"use client";

import Image from "next/image";
import { useActionState, useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { Avatar } from "./avatar-view";
import { idleState, type ActionState } from "@/lib/validation/common";

/** Espelha lib/imagens/processar.ts: a checagem de tamanho aqui é só para não subir arquivo grande. */
const TAMANHO_MAXIMO_BYTES = 5 * 1024 * 1024;
const MENSAGEM_FORMATO = "Envie uma imagem JPG, PNG ou WebP de até 5 MB.";

type AcaoDeFoto = (estado: ActionState, formData: FormData) => Promise<ActionState>;
type AcaoDeRemocao = (estado: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * Envio e remoção de uma foto de perfil. A prévia local aparece antes de enviar. Quem valida de
 * verdade é o servidor (conteúdo do arquivo, não o nome nem o tipo que o navegador informa).
 */
export function PhotoUpload({
  nome,
  colorKey,
  fotoUrl,
  campos = {},
  enviar,
  remover,
  titulo = "Foto",
}: {
  nome: string;
  colorKey: string;
  fotoUrl: string | null;
  /** Campos escondidos enviados junto (ex.: staffId). */
  campos?: Record<string, string>;
  enviar: AcaoDeFoto;
  remover: AcaoDeRemocao;
  titulo?: string;
}) {
  const id = useId();
  const formulario = useRef<HTMLFormElement>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  // Depois de salvar, a prévia sai e o campo volta vazio. Se falhar, a prévia fica para tentar de novo.
  const [estadoEnvio, acaoEnvio, enviando] = useActionState<ActionState, FormData>(async (anterior, formData) => {
    const resultado = await enviar(anterior, formData);
    if (resultado.ok) {
      setPrevia(null);
      formulario.current?.reset();
    }
    return resultado;
  }, idleState);
  const [estadoRemocao, acaoRemocao, removendo] = useActionState<ActionState, FormData>(remover, idleState);
  // Libera a URL da prévia quando ela muda ou a tela sai.
  useEffect(() => {
    if (!previa) return;
    return () => URL.revokeObjectURL(previa);
  }, [previa]);

  function aoEscolher(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) {
      setPrevia(null);
      setErroLocal(null);
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO_BYTES) {
      evento.target.value = "";
      setPrevia(null);
      setErroLocal(MENSAGEM_FORMATO);
      return;
    }
    setErroLocal(null);
    setPrevia(URL.createObjectURL(arquivo));
  }

  const erroDoServidor = !estadoEnvio.ok && estadoEnvio.message ? estadoEnvio.message : !estadoRemocao.ok && estadoRemocao.message ? estadoRemocao.message : null;
  const mensagemDeErro = erroLocal ?? erroDoServidor;
  const mensagemDeSucesso = estadoEnvio.ok ? estadoEnvio.message : estadoRemocao.ok ? estadoRemocao.message : null;
  const ocupado = enviando || removendo;

  return (
    <section aria-labelledby={`${id}-titulo`} aria-busy={ocupado} className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="flex items-center gap-4">
        {previa ? (
          <Image src={previa} alt={`Prévia da nova foto de ${nome}`} width={96} height={96} unoptimized className="size-24 rounded-full object-cover" />
        ) : (
          <Avatar name={nome} colorKey={colorKey} src={fotoUrl} size="lg" decorative />
        )}
        <div className="min-w-0">
          <h2 id={`${id}-titulo`} className="text-sm font-semibold">{titulo}</h2>
          <p id={`${id}-dica`} className="text-xs text-muted">JPG, PNG ou WebP, até 5 MB. Recortamos a imagem em quadrado.</p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <form ref={formulario} action={acaoEnvio} className="flex flex-wrap items-center gap-2">
          {Object.entries(campos).map(([nomeCampo, valor]) => (
            <input key={nomeCampo} type="hidden" name={nomeCampo} value={valor} />
          ))}
          <input
            id={`${id}-arquivo`}
            type="file"
            name="foto"
            accept="image/jpeg,image/png,image/webp"
            aria-describedby={`${id}-dica`}
            onChange={aoEscolher}
            disabled={ocupado}
            className="peer sr-only"
          />
          <label
            htmlFor={`${id}-arquivo`}
            className="inline-flex min-h-9 cursor-pointer items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium hover:bg-hover peer-focus-visible:ring-2 peer-focus-visible:ring-primary"
          >
            Trocar foto
          </label>
          <button
            type="submit"
            disabled={!previa || ocupado}
            className="inline-flex min-h-9 items-center rounded-sm bg-primary px-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {enviando ? "Enviando…" : "Salvar foto"}
          </button>
        </form>

        {fotoUrl && (
          <form action={acaoRemocao}>
            {Object.entries(campos).map(([nomeCampo, valor]) => (
              <input key={nomeCampo} type="hidden" name={nomeCampo} value={valor} />
            ))}
            <button type="submit" disabled={ocupado} className="min-h-9 rounded-sm px-3 text-sm font-medium text-danger hover:bg-danger-bg disabled:opacity-50">
              {removendo ? "Removendo…" : "Remover foto"}
            </button>
          </form>
        )}

        {mensagemDeErro && <p role="alert" className="text-sm text-danger">{mensagemDeErro}</p>}
        {!mensagemDeErro && mensagemDeSucesso && <p role="status" className="text-sm text-success">{mensagemDeSucesso}</p>}
      </div>
    </section>
  );
}
