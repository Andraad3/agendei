"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/painel/form-message";
import { Field, inputClass } from "@/components/painel/field";
import { SubmitButton } from "@/components/painel/submit-button";
import { idleState, type ActionState } from "@/lib/validation/common";
import { updateBusinessSettings } from "./actions";
import Link from "next/link";
import { useState } from "react";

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
  slug: string;
};

export function SettingsForm({ values, timezones }: { values: Values; timezones: string[] }) {
  const [state, action] = useActionState<ActionState, FormData>(updateBusinessSettings, idleState);
  const [bio, setBio] = useState(values.bio);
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
      <section className="flex flex-col gap-5 rounded-2xl border border-zinc-200 bg-white p-5" aria-labelledby="perfil-publico">
        <div>
          <h2 id="perfil-publico" className="text-lg font-semibold">Página pública</h2>
          <p className="mt-1 text-sm text-zinc-600">Adicione informações para seus clientes encontrarem e reconhecerem seu negócio.</p>
          <Link className="mt-2 inline-block text-sm font-medium underline" href={`/${values.slug}`} target="_blank" rel="noopener">Ver página</Link>
        </div>
        <Field label="Bio" error={state.fieldErrors?.bio} hint={`${bio.length}/160 caracteres`}>
          <textarea name="bio" maxLength={160} value={bio} onChange={(event) => setBio(event.target.value)} className={`${inputClass} min-h-24`} />
        </Field>
        <Field label="WhatsApp" error={state.fieldErrors?.whatsapp} hint="Ex.: (11) 99999-8888">
          <input name="whatsapp" type="tel" defaultValue={values.whatsapp} className={inputClass} />
        </Field>
        <Field label="Instagram" error={state.fieldErrors?.instagram} hint="@usuario ou link do perfil">
          <input name="instagram" defaultValue={values.instagram} className={inputClass} />
        </Field>
        <Field label="Endereço" error={state.fieldErrors?.address}>
          <input name="address" maxLength={200} defaultValue={values.address} className={inputClass} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-zinc-800">Cor de destaque</legend>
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
      </section>
      <FormMessage state={state} />
      <div>
        <SubmitButton>Salvar configurações</SubmitButton>
      </div>
    </form>
  );
}
