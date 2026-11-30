"use client";

import { startTransition, useActionState, useId, useState } from "react";
import { Alert, Badge, Button, ConfirmDialog, useToast } from "@/components/ui";
import { ROTULO_DO_ACESSO } from "@/lib/profissional/selo";
import type { EstadoDeAcesso } from "@/lib/profissional/convites";
import { convidarProfissional, gerarLinkDoConvite, revogarAcesso } from "./acesso-actions";
import { acessoIdle, type AcessoState } from "./acesso-estado";

const EXPLICACAO: Record<EstadoDeAcesso, string> = {
  "sem-acesso": "O profissional ainda não entrou no painel. Ele vê só a própria agenda e os próprios bloqueios.",
  "convite-enviado": "Há um convite pendente. Um convite novo invalida o anterior.",
  "com-acesso": "Ele entra no painel com a própria senha. Revogar apaga as sessões dele.",
};

export function AcessoProfissional({
  staffId,
  nome,
  email,
  estado,
}: {
  staffId: string;
  nome: string;
  email: string | null;
  estado: EstadoDeAcesso;
}) {
  const { notificar } = useToast();
  const [confirmandoRevogacao, setConfirmandoRevogacao] = useState(false);
  const idDoAviso = useId();
  const [linkAtual, agirNoConvite, convidando] = useActionState<AcessoState, FormData>(async (anterior, dados) => {
    const acao = dados.has("gerarLink") ? gerarLinkDoConvite : convidarProfissional;
    const resultado = await acao(anterior, dados);
    if (resultado.ok && resultado.message) notificar(resultado.message, { tone: "success" });
    return resultado;
  }, acessoIdle);
  const [revogacao, revogar, revogando] = useActionState<AcessoState, FormData>(async (anterior, dados) => {
    const resultado = await revogarAcesso(anterior, dados);
    if (resultado.ok) {
      setConfirmandoRevogacao(false);
      notificar(resultado.message ?? "Acesso revogado.", { tone: "success" });
    }
    return resultado;
  }, acessoIdle);

  const rotulo = ROTULO_DO_ACESSO[estado];
  const semEmail = !email;

  return (
    <section aria-label="Acesso ao painel" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">Acesso ao painel</h3>
        <Badge tone={rotulo.tom}>{rotulo.texto}</Badge>
      </div>
      <p className="wrap-anywhere text-sm text-muted">{EXPLICACAO[estado]}</p>

      {estado !== "com-acesso" ? (
        <div className="flex flex-col gap-3">
          {semEmail ? (
            <p id={idDoAviso} className="wrap-anywhere text-sm text-muted">
              Cadastre o e-mail de {nome} para convidá-lo por e-mail. Mesmo sem e-mail, dá para gerar um link e mandar pelo WhatsApp.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <form action={agirNoConvite}>
              <input type="hidden" name="staffId" value={staffId} />
              <Button type="submit" disabled={semEmail || convidando} aria-describedby={semEmail ? idDoAviso : undefined}>
                Convidar para o painel
              </Button>
            </form>
            <form action={agirNoConvite}>
              <input type="hidden" name="staffId" value={staffId} />
              <input type="hidden" name="gerarLink" value="1" />
              <Button type="submit" variant="default" disabled={convidando}>Copiar link do convite</Button>
            </form>
          </div>
          {convidando && <p role="status" className="text-sm text-muted">Preparando convite…</p>}
          {linkAtual.link && <LinkDoConvite key={linkAtual.link} state={linkAtual} />}
          {!linkAtual.link && linkAtual.message && <Alert tone="danger" inline>{linkAtual.message}</Alert>}
        </div>
      ) : (
        <div>
          <Button type="button" variant="danger-ghost" onClick={() => setConfirmandoRevogacao(true)}>
            Revogar acesso
          </Button>
          <ConfirmDialog
            open={confirmandoRevogacao}
            onClose={() => setConfirmandoRevogacao(false)}
            titulo="Revogar acesso?"
            descricao={`${nome} perde o acesso ao painel e precisará de um novo convite.`}
            confirmarRotulo={revogando ? "Revogando…" : "Confirmar revogação"}
            perigo
            pendente={revogando}
            erro={revogacao.ok ? undefined : revogacao.message}
            onConfirm={() => {
              const dados = new FormData();
              dados.set("staffId", staffId);
              startTransition(() => revogar(dados));
            }}
          />
        </div>
      )}
    </section>
  );
}

/** Link do convite com botão de copiar. Mostra o campo também, para copiar à mão se o botão falhar. */
function LinkDoConvite({ state }: { state: AcessoState }) {
  const [copiado, setCopiado] = useState(false);
  const campoId = useId();
  if (!state.link) return null;
  const link = state.link;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
    } catch {
      // Sem permissão de área de transferência: o campo abaixo fica selecionável.
      setCopiado(false);
    }
  };

  return (
    <div role="status" className="flex flex-col gap-2 rounded-md border border-border bg-page p-3">
      {!state.ok && <p className="text-sm">{state.message}</p>}
      <label htmlFor={campoId} className="text-xs font-medium text-muted">
        Link do convite
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={campoId}
          readOnly
          value={link}
          onFocus={(evento) => evento.currentTarget.select()}
          className="min-w-0 flex-1 rounded-sm border border-border bg-surface px-3 py-2 text-xs"
        />
        <Button type="button" variant="default" onClick={copiar}>
          {copiado ? "Link copiado" : "Copiar"}
        </Button>
      </div>
    </div>
  );
}
