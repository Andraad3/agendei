"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/painel/form-message";
import { Field, inputClass, secondaryButtonClass } from "@/components/painel/field";
import { SubmitButton } from "@/components/painel/submit-button";
import { idleState, type ActionState } from "@/lib/validation/common";
import { createTimeOff, deleteTimeOff } from "./actions";

export function TimeOffForm({ staffId }: { staffId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(createTimeOff, idleState);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <input type="hidden" name="staffId" value={staffId} />
      <Field label="Início" error={state.fieldErrors?.startsAt}>
        <input type="datetime-local" name="startsAt" required className={inputClass} />
      </Field>
      <Field label="Fim" error={state.fieldErrors?.endsAt}>
        <input type="datetime-local" name="endsAt" required className={inputClass} />
      </Field>
      <SubmitButton>Bloquear</SubmitButton>
      <div className="sm:col-span-3">
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function DeleteTimeOffButton({ id }: { id: string }) {
  const [state, action] = useActionState<ActionState, FormData>(deleteTimeOff, idleState);
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <SubmitButton pendingLabel="Removendo..." className={`${secondaryButtonClass} text-red-700`}>
        Remover
      </SubmitButton>
      {state.message && !state.ok ? <span className="text-xs text-red-700">{state.message}</span> : null}
    </form>
  );
}
