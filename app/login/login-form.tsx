"use client";

import { useActionState } from "react";
import { idleState } from "@/lib/validation/common";
import { entrarComSenha } from "./actions";
import { Alert, Button, Input } from "@/components/ui";

export function LoginForm() {
  const [state, action, pending] = useActionState(entrarComSenha, idleState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium">
        E-mail
        <Input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          placeholder="voce@exemplo.com"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Senha
        <Input
          name="senha"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      {state.fieldErrors ? (
        <p className="text-sm text-danger">{Object.values(state.fieldErrors)[0]}</p>
      ) : null}
      {state.message ? (
        <Alert tone="danger" inline>
          {state.message}
        </Alert>
      ) : null}
      <Button
        type="submit"
        disabled={pending}
        className="w-full"
      >
        {pending ? "Entrando..." : "Entrar"}
      </Button>
    </form>
  );
}
