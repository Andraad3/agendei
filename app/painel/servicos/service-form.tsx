"use client";

import { startTransition, useActionState } from "react";
import { Trash2 } from "lucide-react";
import { idleState, type ActionState } from "@/lib/validation/common";
import { createService, updateService } from "./actions";
import { Button, Field, FormMessage, Input, Switch } from "@/components/ui";

export type ServiceValues = {
  id: string;
  name: string;
  durationMinutes: number;
  priceInput: string;
  active: boolean;
};

/**
 * Dados de um serviço: cria (sem `service`) ou edita. Quando salva, avisa `aoSalvar` com a
 * mensagem do servidor (quem abriu a janela fecha e mostra o Toast). Erro fica aqui, inline.
 * Excluir pede confirmação a quem abriu (`aoExcluir`).
 */
export function ServiceForm({
  service,
  aoSalvar,
  aoCancelar,
  aoSalvarPendente,
  aoExcluir,
}: {
  service?: ServiceValues;
  aoSalvar: (mensagem: string) => void;
  aoCancelar: () => void;
  aoSalvarPendente: (pendente: boolean) => void;
  aoExcluir?: () => void;
}) {
  const [state, action, pendente] = useActionState<ActionState, FormData>(async (anterior, formData) => {
    try {
      const resultado = await (service ? updateService : createService)(anterior, formData);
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
      {service ? <input type="hidden" name="id" value={service.id} /> : null}
      <Field label="Nome" error={state.fieldErrors?.name}>
        <Input name="name" required maxLength={80} defaultValue={service?.name ?? ""} data-autofocus="" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Duração (min)" error={state.fieldErrors?.durationMinutes}>
          <Input
            name="durationMinutes"
            type="number"
            inputMode="numeric"
            min={5}
            max={600}
            required
            defaultValue={service?.durationMinutes ?? 30}
          />
        </Field>
        <Field label="Preço (R$)" error={state.fieldErrors?.price} hint="Ex.: 45,00">
          <Input name="price" inputMode="decimal" required defaultValue={service?.priceInput ?? "0,00"} />
        </Field>
      </div>
      <Switch
        name="active"
        defaultChecked={service?.active ?? true}
        rotulo="Ativo"
        descricao="Inativo some da página de reservas, mas continua no histórico."
      />
      <FormMessage state={state} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        {aoExcluir ? (
          <Button type="button" variant="danger-ghost" onClick={aoExcluir} disabled={pendente}>
            <Trash2 size={15} aria-hidden="true" />
            Excluir serviço
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="default" onClick={aoCancelar} disabled={pendente}>
            Cancelar
          </Button>
          <Button type="submit" loading={pendente}>{pendente ? "Salvando…" : service ? "Salvar" : "Adicionar serviço"}</Button>
        </div>
      </div>
    </form>
  );
}
