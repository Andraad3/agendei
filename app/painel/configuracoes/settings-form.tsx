"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/painel/form-message";
import { SubmitButton } from "@/components/painel/submit-button";
import { idleState, type ActionState } from "@/lib/validation/common";
import { updateBusinessSettings } from "./actions";
import { Card, Field, Input, Select, Textarea } from "@/components/ui";

type Values = {
  name: string;
  timezone: string;
  minNoticeMinutes: number;
  bufferMinutes: number;
  cancelNoticeMinutes: number;
  bio: string;
  whatsapp: string;
  instagram: string;
  address: string;
  accentColor: string;
};

export function SettingsForm({ values, timezones }: { values: Values; timezones: string[] }) {
  const [state, action] = useActionState<ActionState, FormData>(updateBusinessSettings, idleState);
  const [bio, setBio] = useState(values.bio);
  return (
    <form action={action} className="flex flex-col gap-5">
      <Card className="flex w-full max-w-2xl flex-col gap-5">
        <h2 className="text-lg font-semibold">Regras de agendamento</h2>
        <Field label="Nome do negócio" error={state.fieldErrors?.name}>
          <Input name="name" required maxLength={80} defaultValue={values.name} />
        </Field>
        <Field label="Fuso horário" error={state.fieldErrors?.timezone} hint="Mudar o fuso não move reservas já feitas.">
          <Select name="timezone" defaultValue={values.timezone}>
            {timezones.map((zone) => (
              <option key={zone} value={zone}>
                {zone.replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Antecedência mínima para reservar (min)"
          error={state.fieldErrors?.minNoticeMinutes}
          hint="Ex.: 60 = o cliente só reserva com 1 hora de antecedência."
        >
          <Input name="minNoticeMinutes" type="number" inputMode="numeric" min={0} required defaultValue={values.minNoticeMinutes} />
        </Field>
        <Field
          label="Intervalo entre atendimentos (min)"
          error={state.fieldErrors?.bufferMinutes}
          hint="Folga automática entre dois atendimentos do mesmo profissional."
        >
          <Input name="bufferMinutes" type="number" inputMode="numeric" min={0} max={240} required defaultValue={values.bufferMinutes} />
        </Field>
        <Field
          label="Antecedência para cancelar ou remarcar (min)"
          error={state.fieldErrors?.cancelNoticeMinutes}
          hint="Depois desse prazo, o cliente não cancela pelo link."
        >
          <Input name="cancelNoticeMinutes" type="number" inputMode="numeric" min={0} required defaultValue={values.cancelNoticeMinutes} />
        </Field>
        <SubmitButton>Salvar configurações</SubmitButton>
      </Card>
      <Card className="flex w-full max-w-2xl flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold">Página pública</h2>
          <p className="mt-1 text-sm text-muted">Adicione informações para seus clientes encontrarem e reconhecerem seu negócio.</p>
        </div>
        <Field label="Bio" error={state.fieldErrors?.bio} hint={`${bio.length}/160 caracteres`}>
          <Textarea name="bio" maxLength={160} value={bio} onChange={(event) => setBio(event.target.value)} />
        </Field>
        <Field label="WhatsApp" error={state.fieldErrors?.whatsapp} hint="Ex.: (11) 99999-8888">
          <Input name="whatsapp" type="tel" defaultValue={values.whatsapp} />
        </Field>
        <Field label="Instagram" error={state.fieldErrors?.instagram} hint="@usuario ou link do perfil">
          <Input name="instagram" defaultValue={values.instagram} />
        </Field>
        <Field label="Endereço" error={state.fieldErrors?.address}>
          <Input name="address" maxLength={200} defaultValue={values.address} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-text">Cor de destaque</legend>
          <div role="radiogroup" aria-label="Cor de destaque" className="flex gap-3">
            {[
              ["blue", "#2563eb", "Azul"], ["green", "#16a34a", "Verde"], ["purple", "#9333ea", "Roxo"],
              ["orange", "#ea580c", "Laranja"], ["pink", "#db2777", "Rosa"], ["teal", "#0d9488", "Turquesa"],
            ].map(([value, color, label]) => (
              <label key={value} title={label} className="cursor-pointer">
                <input type="radio" name="accentColor" value={value} defaultChecked={values.accentColor === value} className="peer sr-only" />
                <span aria-label={label} className="block size-9 rounded-full border-2 border-white ring-1 ring-zinc-300 peer-checked:ring-4 peer-checked:ring-zinc-500" style={{ backgroundColor: color }} />
              </label>
            ))}
          </div>
        </fieldset>
        <SubmitButton>Salvar página pública</SubmitButton>
      </Card>
      <FormMessage state={state} />
    </form>
  );
}
