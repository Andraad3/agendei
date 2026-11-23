"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/painel/form-message";
import { SubmitButton } from "@/components/painel/submit-button";
import { idleState, type ActionState } from "@/lib/validation/common";
import { updateBusinessSettings } from "./actions";
import { Card, Field, Input, Select, Textarea } from "@/components/ui";
import { BannerSecao } from "./banner-secao";
import { Ticket } from "@/components/marca";
import { estiloDoTema, TEMAS_NEGOCIO } from "@/lib/tema/negocio";
import { ACCENT_COLORS } from "@/lib/validation/business-profile";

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
            {ACCENT_COLORS.map((value) => {
              const label = TEMAS_NEGOCIO[value].nome;
              return (
                <label key={value} title={label} className="cursor-pointer" style={estiloDoTema(value)}>
                  <input type="radio" name="accentColor" value={value} checked={destaque === value} onChange={() => setDestaque(value)} className="peer sr-only" />
                  <span aria-label={label} className="block size-9 rounded-full border-2 border-surface bg-[var(--negocio-fundo)] ring-1 ring-border-forte peer-checked:ring-4 peer-checked:ring-text peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-text" />
                </label>
              );
            })}
          </div>
          <div className="mt-4 max-w-sm rounded-2xl bg-[var(--negocio-fundo)] p-4 text-[var(--negocio-texto)]" style={estiloDoTema(destaque)}>
            <p className="text-xs font-semibold">Prévia da página pública</p>
            <p className="mt-2 font-display text-3xl font-black uppercase leading-none">{nome}</p>
            <Ticket className="mt-3" canhoto={<span className="font-display text-xl font-black">15:30</span>}>
              <span className="text-sm font-semibold">Escolher serviço</span>
            </Ticket>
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

