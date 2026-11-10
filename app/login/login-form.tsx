"use client";

import { useActionState } from "react";
import { requestMagicLink } from "./actions";
import { idleState } from "@/lib/validation/common";

export function LoginForm() {
  const [state, action, pending] = useActionState(requestMagicLink, idleState);

  if (state.ok) {
    return (
      <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        {state.message}
      </div>
    );
  }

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
      {state.fieldErrors?.email ? (
        <p className="text-sm text-red-600">{state.fieldErrors.email}</p>
      ) : null}
      {state.message && !state.ok ? (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-zinc-900 px-4 py-3 text-base font-medium text-white disabled:opacity-60"
      >
        {pending ? "Enviando..." : "Receber link de acesso"}
      </button>
    </form>
  );
}
