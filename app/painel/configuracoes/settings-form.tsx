"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/painel/form-message";
import { SubmitButton } from "@/components/painel/submit-button";
import { idleState, type ActionState } from "@/lib/validation/common";
import { updateBusinessSettings } from "./actions";
import { Card, Field, Input, Select, Textarea } from "@/components/ui";
import { BannerSecao } from "./banner-secao";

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
  bannerUrl: string | null;
  bannerTint: string | null;
};

export function SettingsForm({ values, timezones }: { values: Values; timezones: string[] }) {
  const [state, action] = useActionState<ActionState, FormData>(updateBusinessSettings, idleState);
  const [nome, setNome] = useState(values.name);
  const [bio, setBio] = useState(values.bio);
  const [destaque, setDestaque] = useState(values.accentColor);
  return (
    <>
    <form action={action} className="flex flex-col gap-5">
      <Card className="flex w-full max-w-2xl flex-col gap-5">
        <h2 className="text-lg font-semibold">Regras de agendamento</h2>
        <Field label="Nome do negócio" error={state.fieldErrors?.name}>
          <Input name="name" required maxLength={80} value={nome} onChange={(event) => setNome(event.target.value)} />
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
                <input type="radio" name="accentColor" value={value} checked={destaque === value} onChange={() => setDestaque(value)} className="peer sr-only" />
                <span aria-label={label} className="block size-9 rounded-full border-2 border-white ring-1 ring-zinc-300 peer-checked:ring-4 peer-checked:ring-zinc-500" style={{ backgroundColor: color }} />
              </label>
            ))}
          </div>
          <div className="mt-4 max-w-sm rounded-2xl bg-page p-4" style={{ background: previewGradient(destaque) }}>
            <p className="text-xs font-semibold text-muted">Prévia da página pública</p>
            <div className="mt-2 rounded-xl bg-surface p-4 text-center shadow-sm"><span className="mx-auto grid size-10 place-items-center rounded-full text-white" style={{ background: `linear-gradient(135deg,${accentHex(destaque)},${neighborHex(destaque)})` }}>{nome.slice(0, 1)}</span><p className="mt-2 font-semibold text-text">{nome}</p><span className="mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold text-white" style={{ backgroundColor: accentHex(destaque) }}>Escolher serviço</span></div>
          </div>
        </fieldset>
        <SubmitButton>Salvar página pública</SubmitButton>
      </Card>
      <FormMessage state={state} />
    </form>
    <BannerSecao nome={nome} bio={bio} destaque={destaque} slug={values.slug} bannerUrl={values.bannerUrl} tint={values.bannerTint} />
    </>
  );
}

function accentHex(color: string) { const values: Record<string, string> = { blue: "#2563eb", green: "#16a34a", purple: "#9333ea", orange: "#ea580c", pink: "#db2777", teal: "#0d9488" }; return values[color] ?? values.blue; }
function neighborHex(color: string) { const values: Record<string, string> = { blue: "#9333ea", green: "#0d9488", purple: "#2563eb", orange: "#db2777", pink: "#ea580c", teal: "#16a34a" }; return values[color] ?? values.purple; }
function previewGradient(color: string) { return `radial-gradient(ellipse at top left, color-mix(in srgb, ${accentHex(color)} 32%, white), transparent 75%), radial-gradient(ellipse at bottom right, color-mix(in srgb, ${neighborHex(color)} 20%, white), white)`; }
