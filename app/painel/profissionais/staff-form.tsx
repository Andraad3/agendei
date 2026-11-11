"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/painel/form-message";
import { Field, inputClass } from "@/components/painel/field";
import { SubmitButton } from "@/components/painel/submit-button";
import { idleState, type ActionState } from "@/lib/validation/common";
import { createStaff, deleteStaff, updateStaff } from "./actions";
import { Trash2 } from "lucide-react";

type ServiceOption = { id: string; name: string; active: boolean };

type StaffValues = {
  id: string;
  name: string;
  email: string | null;
  active: boolean;
  serviceIds: string[];
};

/** Cadastro (sem `staff`) ou edição/exclusão de um profissional. */
export function StaffForm({ staff, services }: { staff?: StaffValues; services: ServiceOption[] }) {
  const [state, action] = useActionState<ActionState, FormData>(staff ? updateStaff : createStaff, idleState);
  const [deleteState, deleteAction] = useActionState<ActionState, FormData>(deleteStaff, idleState);

  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-4">
        {staff ? <input type="hidden" name="id" value={staff.id} /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome" error={state.fieldErrors?.name}>
            <input name="name" required maxLength={80} defaultValue={staff?.name ?? ""} className={inputClass} />
          </Field>
          <Field label="E-mail (opcional)" error={state.fieldErrors?.email}>
            <input
              name="email"
              type="email"
              defaultValue={staff?.email ?? ""}
              className={inputClass}
              placeholder="profissional@exemplo.com"
            />
          </Field>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-zinc-800">Serviços que faz</legend>
          {services.length === 0 ? (
            <p className="text-sm text-zinc-500">Cadastre um serviço antes de vincular.</p>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2">
            {services.map((service) => (
              <label key={service.id} className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  name="serviceIds"
                  value={service.id}
                  defaultChecked={staff?.serviceIds.includes(service.id) ?? false}
                  className="size-4"
                />
                <span>
                  {service.name}
                  {service.active ? "" : " (inativo)"}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="active" defaultChecked={staff?.active ?? true} className="size-4" />
          Ativo (aparece na página de reserva)
        </label>

        <FormMessage state={state} />
        <div>
          <SubmitButton>{staff ? "Salvar" : "Adicionar profissional"}</SubmitButton>
        </div>
      </form>

      {staff ? (
        <form action={deleteAction} className="flex items-center gap-3">
          <input type="hidden" name="id" value={staff.id} />
          <SubmitButton pendingLabel="Excluindo..." className="inline-flex min-h-9 items-center gap-2 rounded-sm px-3 text-sm font-medium text-danger hover:bg-danger-bg"><Trash2 size={15}/>Excluir</SubmitButton>
          <FormMessage state={deleteState} />
        </form>
      ) : null}
    </div>
  );
}
