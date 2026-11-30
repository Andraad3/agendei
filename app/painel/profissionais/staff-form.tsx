"use client";

import { startTransition, useActionState } from "react";
import { Trash2 } from "lucide-react";
import { idleState, type ActionState } from "@/lib/validation/common";
import { createStaff, updateStaff } from "./actions";
import { Button, Field, FormMessage, Input, Switch } from "@/components/ui";

type ServiceOption = { id: string; name: string; active: boolean };

type StaffValues = {
  id: string;
  name: string;
  email: string | null;
  serviceIds: string[];
  active: boolean;
};

/**
 * Dados de um profissional: cria (sem `staff`) ou edita. Quando salva, avisa `aoSalvar` com a
 * mensagem do servidor (quem abriu a janela fecha e mostra o Toast). Erro fica aqui, inline.
 * Excluir pede confirmação a quem abriu (`aoExcluir`).
 */
export function StaffForm({
  staff,
  services,
  aoSalvar,
  aoCancelar,
  aoSalvarPendente,
  aoExcluir,
}: {
  staff?: StaffValues;
  services: ServiceOption[];
  aoSalvar: (mensagem: string) => void;
  aoCancelar: () => void;
  aoSalvarPendente: (pendente: boolean) => void;
  aoExcluir?: () => void;
}) {
  const [state, action, pendente] = useActionState<ActionState, FormData>(async (anterior, formData) => {
    try {
      const resultado = await (staff ? updateStaff : createStaff)(anterior, formData);
      if (resultado.ok) aoSalvar(resultado.message ?? "Salvo.");
      return resultado;
    } finally {
      aoSalvarPendente(false);
    }
  }, idleState);

  return (
    <form onSubmit={(evento) => {
      evento.preventDefault();
      if (pendente) return;
      const dados = new FormData(evento.currentTarget);
      aoSalvarPendente(true);
      startTransition(() => action(dados));
    }} className="flex flex-col gap-4">
      {staff ? <input type="hidden" name="id" value={staff.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome" error={state.fieldErrors?.name}>
          <Input name="name" required maxLength={80} defaultValue={staff?.name ?? ""} data-autofocus="" />
        </Field>
        <Field label="E-mail (opcional)" error={state.fieldErrors?.email}>
          <Input
            name="email"
            type="email"
            defaultValue={staff?.email ?? ""}
            placeholder="profissional@exemplo.com"
          />
        </Field>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-text">Serviços que faz</legend>
        {services.length === 0 ? (
          <p className="text-sm text-muted">Cadastre um serviço antes de vincular.</p>
        ) : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {services.map((service) => (
            <label key={service.id} className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <input
                type="checkbox"
                name="serviceIds"
                value={service.id}
                defaultChecked={staff?.serviceIds.includes(service.id) ?? false}
                className="size-4 shrink-0"
              />
              <span className="min-w-0 wrap-anywhere">
                {service.name}
                {service.active ? "" : " (inativo)"}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Switch
        name="active"
        defaultChecked={staff?.active ?? true}
        rotulo="Ativo (aparece na página de reserva)"
      />
      <FormMessage state={state} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        {aoExcluir ? (
          <Button type="button" variant="danger-ghost" onClick={aoExcluir} disabled={pendente}>
            <Trash2 size={15} aria-hidden="true" />
            Excluir profissional
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="default" onClick={aoCancelar} disabled={pendente}>
            Cancelar
          </Button>
          <Button type="submit" loading={pendente}>{pendente ? "Salvando…" : staff ? "Salvar" : "Adicionar profissional"}</Button>
        </div>
      </div>
    </form>
  );
}
