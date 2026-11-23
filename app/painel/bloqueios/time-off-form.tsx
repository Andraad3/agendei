"use client";

import { useActionState } from "react";
import { idleState, type ActionState } from "@/lib/validation/common";
import { createTimeOff, deleteTimeOff } from "./actions";
import { Field, FormMessage, Input, SubmitButton } from "@/components/ui";

export function TimeOffForm({ staffId }: { staffId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(createTimeOff, idleState);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <input type="hidden" name="staffId" value={staffId} />
      <Field label="Início" error={state.fieldErrors?.startsAt}>
        <Input type="datetime-local" name="startsAt" required />
      </Field>
      <Field label="Fim" error={state.fieldErrors?.endsAt}>
        <Input type="datetime-local" name="endsAt" required />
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
      <SubmitButton pendingLabel="Removendo..." variant="danger-subtle">
        Remover
      </SubmitButton>
      {state.message && !state.ok ? <span className="text-xs text-danger">{state.message}</span> : null}
    </form>
  );
}
