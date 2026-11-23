import type { ActionState } from "@/lib/validation/common";

/** Mensagem geral de sucesso ou erro de uma Server Action de formulário. */
export function FormMessage({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return state.ok ? (
    <p role="status" className="rounded-lg bg-success-bg px-3 py-2 text-sm text-success">
      {state.message}
    </p>
  ) : (
    <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">
      {state.message}
    </p>
  );
}
