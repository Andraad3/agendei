"use client";

import { useActionState } from "react";
import { idleState } from "@/lib/validation/common";
import { Button } from "@/components/ui";
import { criarContaEAceitar, entrarEAceitarConvite } from "./actions";

const campo = "rounded-sm border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-primary";

/**
 * Formulário do convite. Com conta nova: senha e confirmação (mesma regra do cadastro). Com conta
 * existente: só a senha dela. O e-mail aparece, mas não é editável.
 */
export function ConviteForm({ token, email, contaExiste }: { token: string; email: string; contaExiste: boolean }) {
  const acao = contaExiste ? entrarEAceitarConvite : criarContaEAceitar;
  const [state, action, pending] = useActionState(acao, idleState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <label className="flex flex-col gap-1 text-sm font-medium">
        E-mail do convite
        <input name="email" type="email" value={email} readOnly aria-readonly="true" className={`${campo} bg-hover text-muted`} />
      </label>

      {contaExiste ? (
        <p className="text-sm text-zinc-600">Você já tem uma conta com este e-mail. Digite a senha dela para aceitar.</p>
      ) : null}

      <label className="flex flex-col gap-1 text-sm font-medium">
        {contaExiste ? "Senha da sua conta" : "Crie uma senha"}
        <input
          name="senha"
          type="password"
          autoComplete={contaExiste ? "current-password" : "new-password"}
          minLength={contaExiste ? undefined : 8}
          required
          className={campo}
        />
        {contaExiste ? null : <span className="text-xs font-normal text-zinc-500">Pelo menos 8 caracteres.</span>}
        {state.fieldErrors?.senha ? <span className="text-sm font-normal text-red-600">{state.fieldErrors.senha}</span> : null}
      </label>

      {contaExiste ? null : (
        <label className="flex flex-col gap-1 text-sm font-medium">
          Repita a senha
          <input name="confirmacao" type="password" autoComplete="new-password" required className={campo} />
          {state.fieldErrors?.confirmacao ? (
            <span className="text-sm font-normal text-red-600">{state.fieldErrors.confirmacao}</span>
          ) : null}
        </label>
      )}

      {state.message ? (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      ) : null}

      <Button type="submit" disabled={pending} className="w-full py-2.5">
        {pending ? "Aguarde..." : contaExiste ? "Aceitar convite" : "Criar conta e aceitar"}
      </Button>
    </form>
  );
}
