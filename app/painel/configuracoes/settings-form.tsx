"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/painel/form-message";
import { Field, inputClass } from "@/components/painel/field";
import { SubmitButton } from "@/components/painel/submit-button";
import { idleState, type ActionState } from "@/lib/validation/common";
import { updateBusinessSettings } from "./actions";

type Values = {
  name: string;
  timezone: string;
  minNoticeMinutes: number;
  bufferMinutes: number;
  cancelNoticeMinutes: number;
};

export function SettingsForm({ values, timezones }: { values: Values; timezones: string[] }) {
  const [state, action] = useActionState<ActionState, FormData>(updateBusinessSettings, idleState);
  return (
    <form action={action} className="flex flex-col gap-5">
      <Field label="Nome do negócio" error={state.fieldErrors?.name}>
        <input name="name" required maxLength={80} defaultValue={values.name} className={inputClass} />
      </Field>
      <Field label="Fuso horário" error={state.fieldErrors?.timezone} hint="Mudar o fuso não move reservas já feitas.">
        <select name="timezone" defaultValue={values.timezone} className={inputClass}>
          {timezones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replace(/_/g, " ")}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label="Antecedência mínima para reservar (min)"
        error={state.fieldErrors?.minNoticeMinutes}
        hint="Ex.: 60 = o cliente só reserva com 1 hora de antecedência."
      >
        <input name="minNoticeMinutes" type="number" inputMode="numeric" min={0} required defaultValue={values.minNoticeMinutes} className={inputClass} />
      </Field>
      <Field
        label="Intervalo entre atendimentos (min)"
        error={state.fieldErrors?.bufferMinutes}
        hint="Folga automática entre dois atendimentos do mesmo profissional."
      >
        <input name="bufferMinutes" type="number" inputMode="numeric" min={0} max={240} required defaultValue={values.bufferMinutes} className={inputClass} />
      </Field>
      <Field
        label="Antecedência para cancelar ou remarcar (min)"
        error={state.fieldErrors?.cancelNoticeMinutes}
        hint="Depois desse prazo, o cliente não cancela pelo link."
      >
        <input name="cancelNoticeMinutes" type="number" inputMode="numeric" min={0} required defaultValue={values.cancelNoticeMinutes} className={inputClass} />
      </Field>
      <FormMessage state={state} />
      <div>
        <SubmitButton>Salvar configurações</SubmitButton>
      </div>
    </form>
  );
}
