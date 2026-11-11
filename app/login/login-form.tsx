"use client";

import { useActionState } from "react";
import { idleState } from "@/lib/validation/common";
import { entrarComSenha } from "./actions";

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
          className="rounded-lg border border-zinc-300 px-3 py-3 text-base outline-none focus:border-zinc-900"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Senha
        <input
          name="senha"
          type="password"
          autoComplete="current-password"
          required
          className="rounded-lg border border-zinc-300 px-3 py-3 text-base outline-none focus:border-zinc-900"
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
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-zinc-900 px-4 py-3 text-base font-medium text-white disabled:opacity-60"
      >
        {pending ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}
