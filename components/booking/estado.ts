import type { Slot } from "@/lib/availability";

/** Estado devolvido pela Server Action de reserva (consumido por `useActionState`). */
export type EstadoReserva =
  | { status: "idle" }
  | { status: "erro"; mensagem: string }
  /** O horário foi ocupado: a action devolve a lista recarregada do mesmo dia. */
  | { status: "slot_taken"; mensagem: string; slots: Slot[] };

export const ESTADO_INICIAL: EstadoReserva = { status: "idle" };
