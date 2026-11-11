"use client";

import { useActionState } from "react";
import { idleState } from "@/lib/validation/common";
import { criarContaComSenha } from "./actions";

const campo = "rounded-lg border border-zinc-300 px-3 py-3 text-base outline-none focus:border-zinc-900";

export function CadastroForm() {
  const [state, action, pending] = useActionState(criarContaComSenha, idleState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium">
        E-mail
        <input name="email" type="email" inputMode="email" autoComplete="email" required className={campo} />
        {state.fieldErrors?.email ? <span className="text-sm font-normal text-red-600">{state.fieldErrors.email}</span> : null}
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Senha
        <input name="senha" type="password" autoComplete="new-password" minLength={8} required className={campo} />
        <span className="text-xs font-normal text-zinc-500">Pelo menos 8 caracteres.</span>
        {state.fieldErrors?.senha ? <span className="text-sm font-normal text-red-600">{state.fieldErrors.senha}</span> : null}
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Repita a senha
        <input name="confirmacao" type="password" autoComplete="new-password" required className={campo} />
        {state.fieldErrors?.confirmacao ? (
          <span className="text-sm font-normal text-red-600">{state.fieldErrors.confirmacao}</span>
        ) : null}
      </label>
      {state.message && !state.fieldErrors ? (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-zinc-900 px-4 py-3 text-base font-medium text-white disabled:opacity-60"
      >
        {pending ? "Criando conta..." : "Criar conta"}
      </button>
    </form>
  );
}
