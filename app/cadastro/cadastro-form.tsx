"use client";

import { useActionState } from "react";
import { idleState } from "@/lib/validation/common";
import { criarContaComSenha } from "./actions";
import { Alert, Button, Input } from "@/components/ui";

export function CadastroForm() {
  const [state, action, pending] = useActionState(criarContaComSenha, idleState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium">
        E-mail
        <Input name="email" type="email" inputMode="email" autoComplete="email" required />
        {state.fieldErrors?.email ? <span className="text-sm font-normal text-danger">{state.fieldErrors.email}</span> : null}
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Senha
        <Input name="senha" type="password" autoComplete="new-password" minLength={8} required />
        <span className="text-xs font-normal text-muted">Pelo menos 8 caracteres.</span>
        {state.fieldErrors?.senha ? <span className="text-sm font-normal text-danger">{state.fieldErrors.senha}</span> : null}
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Repita a senha
        <Input name="confirmacao" type="password" autoComplete="new-password" required />
        {state.fieldErrors?.confirmacao ? (
          <span className="text-sm font-normal text-danger">{state.fieldErrors.confirmacao}</span>
        ) : null}
      </label>
      {state.message && !state.fieldErrors ? (
        <Alert tone="danger" inline>
          {state.message}
        </Alert>
      ) : null}
      <Button
        type="submit"
        disabled={pending}
        className="w-full"
      >
        {pending ? "Criando conta..." : "Criar conta"}
      </Button>
    </form>
  );
}
