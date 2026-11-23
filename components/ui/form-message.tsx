import type { ActionState } from "@/lib/validation/common";
import { Alert } from "./alert";

/** Mensagem geral de sucesso ou erro de uma Server Action de formulário. */
export function FormMessage({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return <Alert tone={state.ok ? "success" : "danger"}>{state.message}</Alert>;
}
