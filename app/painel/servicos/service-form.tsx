"use client";

import { useActionState } from "react";
import { idleState, type ActionState } from "@/lib/validation/common";
import { createService, deleteService, updateService } from "./actions";
import { Trash2 } from "lucide-react";
import { Field, FormMessage, Input, SubmitButton } from "@/components/ui";

type ServiceValues = {
  id: string;
  name: string;
  durationMinutes: number;
  priceInput: string;
  active: boolean;
};

/** Cria um serviço (sem `service`) ou edita/exclui um existente. */
export function ServiceForm({ service }: { service?: ServiceValues }) {
  const [state, action] = useActionState<ActionState, FormData>(
    service ? updateService : createService,
    idleState,
  );
  const [deleteState, deleteAction] = useActionState<ActionState, FormData>(deleteService, idleState);

  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="grid items-start gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
        {service ? <input type="hidden" name="id" value={service.id} /> : null}
        <Field label="Nome" error={state.fieldErrors?.name}>
          <Input name="name" required maxLength={80} defaultValue={service?.name ?? ""} />
        </Field>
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
        <label className="flex items-center gap-2 pb-2.5 text-sm font-medium">
          <input type="checkbox" name="active" defaultChecked={service?.active ?? true} className="size-4" />
          Ativo
        </label>
        <div className="sm:col-span-4 flex items-center gap-3">
          <SubmitButton>{service ? "Salvar" : "Adicionar serviço"}</SubmitButton>
        </div>
        <div className="sm:col-span-4">
          <FormMessage state={state} />
        </div>
      </form>
      {service ? (
        <form action={deleteAction} className="flex items-center gap-3">
          <input type="hidden" name="id" value={service.id} />
          <DeleteButton />
          <FormMessage state={deleteState} />
        </form>
      ) : null}
    </div>
  );
}

function DeleteButton() {
  return (
    <SubmitButton pendingLabel="Excluindo..." className="inline-flex min-h-9 items-center gap-2 rounded-sm px-3 text-sm font-medium text-danger hover:bg-danger-bg"><Trash2 size={15}/>Excluir</SubmitButton>
  );
}
