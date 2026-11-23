"use client";

import { useActionState, useState } from "react";
import { slugify } from "@/lib/slug";
import { idleState } from "@/lib/validation/common";
import { createBusiness } from "./actions";
import { Field, FormMessage, Input, Select, SubmitButton } from "@/components/ui";

export function OnboardingForm({
  timezones,
  defaultOwnerName,
}: {
  timezones: string[];
  defaultOwnerName: string;
}) {
  const [state, action] = useActionState(createBusiness, idleState);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [createAsStaff, setCreateAsStaff] = useState(true);

  return (
    <form action={action} className="flex flex-col gap-5">
      <Field label="Nome do negócio" error={state.fieldErrors?.name}>
        <Input
          name="name"
          required
          maxLength={80}
          placeholder="Barbearia do Zé"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (!slugEdited) setSlug(slugify(event.target.value));
          }}
        />
      </Field>

      <Field
        label="Endereço da sua página"
        error={state.fieldErrors?.slug}
        hint="Seus clientes reservam em agendei.app/seu-endereço (sugerido pelo nome)."
      >
        <Input
          name="slug"
          required
          maxLength={40}
          value={slug}
          onChange={(event) => {
            setSlugEdited(true);
            setSlug(event.target.value.toLowerCase());
          }}
          autoCapitalize="none"
          spellCheck={false}
        />
      </Field>

      <Field label="Fuso horário" error={state.fieldErrors?.timezone} hint="Os horários da agenda usam este fuso.">
        <Select name="timezone" defaultValue="America/Sao_Paulo">
          {timezones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replace(/_/g, " ")}
            </option>
          ))}
        </Select>
      </Field>

      <div className="rounded-lg border border-border bg-surface p-4">
        <label className="flex items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            name="createOwnerAsStaff"
            checked={createAsStaff}
            onChange={(event) => setCreateAsStaff(event.target.checked)}
            className="size-4"
          />
          Eu também atendo clientes
        </label>
        {createAsStaff ? (
          <div className="mt-3">
            <Field label="Seu nome como profissional" error={state.fieldErrors?.ownerName}>
              <Input
                name="ownerName"
                defaultValue={defaultOwnerName}
                maxLength={80}
              />
            </Field>
          </div>
        ) : (
          <input type="hidden" name="ownerName" value="" />
        )}
      </div>

      <FormMessage state={state} />

      <SubmitButton className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-3 text-base font-medium text-primary-contrast disabled:opacity-60">
        Criar meu negócio
      </SubmitButton>
    </form>
  );
}
