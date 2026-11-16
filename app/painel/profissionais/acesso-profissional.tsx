"use client";

import { useActionState, useId, useState } from "react";
import { Button, Lozenge } from "@/components/ui";
import { SubmitButton } from "@/components/painel/submit-button";
import type { EstadoDeAcesso } from "@/lib/profissional/convites";
import { convidarProfissional, gerarLinkDoConvite, revogarAcesso } from "./acesso-actions";
import { acessoIdle, type AcessoState } from "./acesso-estado";

/** Texto do estado: o rótulo é texto (não só cor), como o Lozenge da lista. */
export const ROTULO_DO_ACESSO: Record<EstadoDeAcesso, { texto: string; tom: "success" | "warning" | "neutral" }> = {
  "com-acesso": { texto: "Com acesso", tom: "success" },
  "convite-enviado": { texto: "Convite enviado", tom: "warning" },
  "sem-acesso": { texto: "Sem acesso", tom: "neutral" },
};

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
  const [convite, convidar] = useActionState<AcessoState, FormData>(convidarProfissional, acessoIdle);
  const [gerado, gerarLink] = useActionState<AcessoState, FormData>(gerarLinkDoConvite, acessoIdle);
  const [revogacao, revogar, revogando] = useActionState<AcessoState, FormData>(revogarAcesso, acessoIdle);
  const [confirmandoRevogacao, setConfirmandoRevogacao] = useState(false);
  const idDoAviso = useId();

  // O link mais recente (gerado agora ou enviado por e-mail) é o que aparece para copiar.
  const linkAtual = gerado.link ? gerado : convite.link ? convite : null;
  const rotulo = ROTULO_DO_ACESSO[estado];
  const semEmail = !email;

  return (
    <section aria-label="Acesso ao painel" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">Acesso ao painel</h3>
        <Lozenge tone={rotulo.tom}>{rotulo.texto}</Lozenge>
      </div>
      <p className="text-sm text-muted">{EXPLICACAO[estado]}</p>

      {estado !== "com-acesso" ? (
        <div className="flex flex-col gap-3">
          {semEmail ? (
            <p id={idDoAviso} className="text-sm text-muted">
              Cadastre o e-mail de {nome} para convidá-lo por e-mail. Mesmo sem e-mail, dá para gerar um link e mandar pelo WhatsApp.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <form action={convidar}>
              <input type="hidden" name="staffId" value={staffId} />
              <Button type="submit" variant="primary" disabled={semEmail} aria-describedby={semEmail ? idDoAviso : undefined}>
                Convidar para o painel
              </Button>
            </form>
            <form action={gerarLink}>
              <input type="hidden" name="staffId" value={staffId} />
              <SubmitButton pendingLabel="Gerando...">Copiar link do convite</SubmitButton>
            </form>
          </div>
          {linkAtual ? <LinkDoConvite state={linkAtual} /> : null}
          {convite.message && !convite.link ? <p role="alert" className="text-sm text-red-700">{convite.message}</p> : null}
          {gerado.message && !gerado.link ? <p role="alert" className="text-sm text-red-700">{gerado.message}</p> : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {confirmandoRevogacao ? (
            <div className="flex flex-col gap-3 rounded-md border border-red-mid bg-red-soft/40 p-4">
              <p className="text-sm">
                Revogar o acesso de <strong>{nome}</strong>? Ele deixa de ver o painel na hora e precisará de um convite novo.
              </p>
              <div className="flex flex-wrap gap-2">
                <form action={revogar}>
                  <input type="hidden" name="staffId" value={staffId} />
                  <Button type="submit" variant="danger" disabled={revogando}>
                    {revogando ? "Revogando..." : "Confirmar revogação"}
                  </Button>
                </form>
                <Button type="button" variant="default" onClick={() => setConfirmandoRevogacao(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <Button type="button" variant="danger" onClick={() => setConfirmandoRevogacao(true)}>
                Revogar acesso
              </Button>
            </div>
          )}
          {revogacao.message ? (
            <p role={revogacao.ok ? "status" : "alert"} className={revogacao.ok ? "text-sm text-success" : "text-sm text-red-700"}>
              {revogacao.message}
            </p>
          ) : null}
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
      <p className="text-sm">{state.message}</p>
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
