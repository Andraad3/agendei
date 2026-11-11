"use client";

import { useActionState } from "react";
import { idleState } from "@/lib/validation/common";
import { entrarComSenha } from "./actions";
import { Button } from "@/components/ui";

export function LoginForm() {
  const [state, action, pending] = useActionState(entrarComSenha, idleState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium">
        E-mail
        <input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          placeholder="voce@exemplo.com"
          className="rounded-sm border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-primary"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Senha
        <input
          name="senha"
          type="password"
          autoComplete="current-password"
          required
          className="rounded-sm border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-primary"
        />
      </label>
      {state.fieldErrors ? (
        <p className="text-sm text-red-600">{Object.values(state.fieldErrors)[0]}</p>
      ) : null}
      {state.message ? (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={pending}
        className="w-full py-2.5"
      >
        {pending ? "Entrando..." : "Entrar"}
      </Button>
    </form>
  );
}
