"use client";

import Image from "next/image";
import { useActionState, useEffect, useId, useRef, useState, startTransition, type ChangeEvent } from "react";
import { Avatar } from "./avatar-view";
import { idleState, type ActionState } from "@/lib/validation/common";
import { Alert } from "./alert";
import { ConfirmDialog } from "./dialog";
import { Button, botaoClasse } from "./button";

/** Espelha lib/imagens/processar.ts: a checagem de tamanho aqui é só para não subir arquivo grande. */
const TAMANHO_MAXIMO_BYTES = 5 * 1024 * 1024;
const MENSAGEM_FORMATO = "Envie uma imagem JPG, PNG ou WebP de até 5 MB.";

type AcaoDeFoto = (estado: ActionState, formData: FormData) => Promise<ActionState>;
type AcaoDeRemocao = (estado: ActionState, formData: FormData) => Promise<ActionState>;

/** Textos dos botões. Padrão: fotos de perfil (E2). O banner (E4) troca só as palavras. */
export type RotulosFoto = { trocar: string; salvar: string; remover: string; confirmarRemocao: string };

const ROTULOS_PADRAO: RotulosFoto = {
  trocar: "Trocar foto",
  salvar: "Salvar foto",
  remover: "Remover foto",
  confirmarRemocao: "Confirmar remoção",
};

/**
 * Envio e remoção de uma imagem (foto de perfil, E2; banner de fundo, E4). A prévia local aparece
 * antes de enviar. Quem valida de verdade é o servidor (conteúdo do arquivo, não o nome nem o tipo
 * que o navegador informa).
 *
 * Variantes do banner: miniatura retangular (`formato="banner"`), nome do campo, textos próprios,
 * remoção com confirmação na própria página (`confirmarRemocao`) e `aoMudarPrevia` para a prévia
 * ao vivo que fica ao lado.
 */
export function PhotoUpload({
  nome,
  colorKey,
  fotoUrl,
  campos = {},
  enviar,
  remover,
  titulo = "Foto",
  formato = "circulo",
  campo = "foto",
  dica = "JPG, PNG ou WebP, até 5 MB. Recortamos a imagem em quadrado.",
  rotulos = ROTULOS_PADRAO,
  altPrevia = `Prévia da nova foto de ${nome}`,
  confirmarRemocao = false,
  aoMudarPrevia,
  nivelTitulo = 2,
  aoConcluir,
}: {
  nome: string;
  colorKey: string;
  fotoUrl: string | null;
  /** Campos escondidos enviados junto (ex.: staffId). */
  campos?: Record<string, string>;
  enviar: AcaoDeFoto;
  remover: AcaoDeRemocao;
  titulo?: string;
  /** "circulo" (avatar) ou "banner" (miniatura retangular 16:9). */
  formato?: "circulo" | "banner";
  /** Nome do campo do arquivo no formulário. */
  campo?: string;
  dica?: string;
  rotulos?: RotulosFoto;
  altPrevia?: string;
  /** Pede confirmação antes de remover (o clique abre a confirmação na própria página). */
  confirmarRemocao?: boolean | "dialog";
  aoConcluir?: (mensagem: string) => void;
  /** Recebe a URL local da prévia (ou null) para quem mostra a prévia ao lado. */
  aoMudarPrevia?: (url: string | null) => void;
  /** Nível do título (h2 por padrão; h3 quando a foto vive dentro de uma janela com título h2). */
  nivelTitulo?: 2 | 3;
}) {
  const Titulo = nivelTitulo === 3 ? "h3" : "h2";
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
      aoConcluir?.(resultado.message ?? "Foto salva.");
    }
    return resultado;
  }, idleState);
  const [estadoRemocao, acaoRemocao, removendo] = useActionState<ActionState, FormData>(async (anterior, dados) => {
    const resultado = await remover(anterior, dados);
    if (resultado.ok) aoConcluir?.(resultado.message ?? "Foto removida.");
    return resultado;
  }, idleState);
  // Libera a URL da prévia quando ela muda ou a tela sai.
  useEffect(() => {
    if (!previa) return;
    return () => URL.revokeObjectURL(previa);
  }, [previa]);
  useEffect(() => {
    aoMudarPrevia?.(previa);
  }, [previa, aoMudarPrevia]);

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
  const banner = formato === "banner";

  return (
    <section aria-labelledby={`${id}-titulo`} aria-busy={ocupado} className={banner ? "flex flex-col gap-4" : "flex flex-col gap-4 sm:flex-row sm:items-center"}>
      <div className={banner ? "flex flex-col gap-3" : "flex items-center gap-4"}>
        {banner ? (
          previa ? (
            <Image src={previa} alt={altPrevia} width={160} height={90} unoptimized className="h-[90px] w-40 rounded-xl object-cover" />
          ) : fotoUrl ? (
            <Image src={fotoUrl} alt="Banner atual" width={160} height={90} unoptimized className="h-[90px] w-40 rounded-xl object-cover" />
          ) : (
            <div aria-hidden="true" className="grid h-[90px] w-40 place-items-center rounded-xl border border-dashed border-border text-xs text-subtle">Sem banner</div>
          )
        ) : previa ? (
          <Image src={previa} alt={altPrevia} width={96} height={96} unoptimized className="size-24 rounded-full object-cover" />
        ) : (
          <Avatar name={nome} colorKey={colorKey} src={fotoUrl} size="lg" decorative />
        )}
        <div className="min-w-0">
          <Titulo id={`${id}-titulo`} className="text-sm font-semibold">{titulo}</Titulo>
          <p id={`${id}-dica`} className="text-xs text-muted">{dica}</p>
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
            name={campo}
            accept="image/jpeg,image/png,image/webp"
            aria-describedby={`${id}-dica`}
            onChange={aoEscolher}
            disabled={ocupado}
            className="peer sr-only"
          />
          <label
            htmlFor={`${id}-arquivo`}
            className={botaoClasse({ variant: "default", className: "cursor-pointer whitespace-nowrap peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--cor-foco)]" })}
          >
            {rotulos.trocar}
          </label>
          <Button type="submit" disabled={!previa || ocupado} className="whitespace-nowrap">
            {enviando ? "Enviando…" : rotulos.salvar}
          </Button>
        </form>

        {fotoUrl && (
          // A chave é a URL: ao trocar o banner, a confirmação aberta de antes não sobra.
          <Remocao
            key={fotoUrl}
            acao={acaoRemocao}
            campos={campos}
            ocupado={ocupado}
            removendo={removendo}
            rotulos={rotulos}
            confirmar={confirmarRemocao}
            erro={estadoRemocao.ok ? undefined : estadoRemocao.message}
          />
        )}

        {mensagemDeErro && !(confirmarRemocao === "dialog" && mensagemDeErro === estadoRemocao.message) && <Alert tone="danger" inline>{mensagemDeErro}</Alert>}
        {!aoConcluir && !mensagemDeErro && mensagemDeSucesso && <Alert tone="success" inline>{mensagemDeSucesso}</Alert>}
      </div>
    </section>
  );
}

/**
 * Botão de remover. Sem `confirmar`, o clique envia direto (fotos de perfil). Com `confirmar`, o
 * primeiro clique abre a pergunta na própria página; só o "Confirmar remoção" envia.
 */
function Remocao({
  acao,
  campos,
  ocupado,
  removendo,
  rotulos,
  confirmar,
  erro,
}: {
  acao: (formData: FormData) => void;
  campos: Record<string, string>;
  ocupado: boolean;
  removendo: boolean;
  rotulos: RotulosFoto;
  confirmar: boolean | "dialog";
  erro?: string;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const camposEscondidos = Object.entries(campos).map(([nomeCampo, valor]) => (
    <input key={nomeCampo} type="hidden" name={nomeCampo} value={valor} />
  ));

  if (confirmar === "dialog") {
    return (
      <>
        <Button type="button" variant="danger-ghost" disabled={ocupado} onClick={() => setConfirmando(true)} className="self-start">
          {rotulos.remover}
        </Button>
        <ConfirmDialog
          open={confirmando}
          onClose={() => setConfirmando(false)}
          titulo="Remover a foto?"
          descricao="A foto sai da página de reservas."
          confirmarRotulo={removendo ? "Removendo…" : rotulos.confirmarRemocao}
          pendente={removendo}
          perigo
          erro={erro}
          onConfirm={() => {
            const dados = new FormData();
            for (const [nome, valor] of Object.entries(campos)) dados.set(nome, valor);
            startTransition(() => acao(dados));
          }}
        />
      </>
    );
  }

  if (!confirmar) {
    return (
      <form action={acao}>
        {camposEscondidos}
        <Button type="submit" variant="danger-ghost" disabled={ocupado} className="whitespace-nowrap">
          {removendo ? "Removendo…" : rotulos.remover}
        </Button>
      </form>
    );
  }

  if (!confirmando) {
    return (
      <Button type="button" variant="danger-ghost" disabled={ocupado} onClick={() => setConfirmando(true)} className="self-start whitespace-nowrap">
        {rotulos.remover}
      </Button>
    );
  }

  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      {camposEscondidos}
      <p className="w-full text-sm text-muted">Tirar a imagem da página pública?</p>
      <Button type="submit" variant="danger" disabled={ocupado} className="whitespace-nowrap">
        {removendo ? "Removendo…" : rotulos.confirmarRemocao}
      </Button>
      <Button type="button" variant="default" disabled={ocupado} onClick={() => setConfirmando(false)}>
        Cancelar
      </Button>
    </form>
  );
}
