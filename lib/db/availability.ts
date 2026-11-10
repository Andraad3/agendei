import "server-only";
import type { Slot } from "@/lib/availability";

/**
 * Busca no banco os dados do dia e chama `computeAvailability` (T2).
 *
 * CONTRATO congelado pelo coordenador antes da fase 2. A T2 implementa; a T4 consome.
 * Usa o cliente público (anon): não exige login.
 */
export type GetAvailabilityParams = {
  businessId: string;
  serviceId: string;
  /** Um profissional específico, ou "any" para "qualquer profissional". */
  staffId: string | "any";
  /** Dia local do negócio, "YYYY-MM-DD". */
  date: string;
};

export async function getAvailability(params: GetAvailabilityParams): Promise<Slot[]> {
  void params;
  throw new Error("getAvailability: não implementado (T2)");
}
