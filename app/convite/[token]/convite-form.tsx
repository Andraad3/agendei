"use client";

import { useActionState } from "react";
import { idleState } from "@/lib/validation/common";
import { Alert, Button, Input } from "@/components/ui";
import { criarContaEAceitar, entrarEAceitarConvite } from "./actions";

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
        <Input name="email" type="email" value={email} readOnly aria-readonly="true" className="text-muted" />
      </label>

      {contaExiste ? (
        <p className="text-sm text-muted">Você já tem uma conta com este e-mail. Digite a senha dela para aceitar.</p>
      ) : null}

      <label className="flex flex-col gap-1 text-sm font-medium">
        {contaExiste ? "Senha da sua conta" : "Crie uma senha"}
        <Input
          name="senha"
          type="password"
          autoComplete={contaExiste ? "current-password" : "new-password"}
          minLength={contaExiste ? undefined : 8}
          required
         
        />
        {contaExiste ? null : <span className="text-xs font-normal text-muted">Pelo menos 8 caracteres.</span>}
        {state.fieldErrors?.senha ? <span className="text-sm font-normal text-danger">{state.fieldErrors.senha}</span> : null}
      </label>

      {contaExiste ? null : (
        <label className="flex flex-col gap-1 text-sm font-medium">
          Repita a senha
          <Input name="confirmacao" type="password" autoComplete="new-password" required />
          {state.fieldErrors?.confirmacao ? (
            <span className="text-sm font-normal text-danger">{state.fieldErrors.confirmacao}</span>
          ) : null}
        </label>
      )}

      {state.message ? (
        <Alert tone="danger" inline>
          {state.message}
        </Alert>
      ) : null}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Aguarde..." : contaExiste ? "Aceitar convite" : "Criar conta e aceitar"}
      </Button>
    </form>
  );
}
