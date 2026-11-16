/**
 * Para onde cada conta vai depois de entrar (login, cadastro, convite e /painel).
 *
 *   dono de negócio              → /painel/agenda
 *   profissional ligado          → /profissional (vale também para quem é dono e profissional:
 *                                  o dono fica no painel e vê o link "Minha agenda de profissional")
 *   nenhum dos dois             → /painel/onboarding
 */
import { buscarNegocioDoDono } from "@/lib/painel/negocio";
import { buscarVinculoDoProfissional } from "./vinculo";

export type Destino = "/painel/agenda" | "/profissional" | "/painel/onboarding";

/** Regra pura: dado o papel da conta, o destino. */
export function escolherDestino(papeis: { dono: boolean; profissional: boolean }): Destino {
  if (papeis.dono) return "/painel/agenda";
  if (papeis.profissional) return "/profissional";
  return "/painel/onboarding";
}

/** Destino da conta, consultando o banco (dono e vínculo de profissional). */
export async function destinoDepoisDoLogin(userId: string): Promise<Destino> {
  const [negocio, vinculo] = await Promise.all([buscarNegocioDoDono(userId), buscarVinculoDoProfissional(userId)]);
  return escolherDestino({ dono: negocio !== null, profissional: vinculo !== null });
}

/**
 * Para o /painel quando a conta não tem negócio: profissional vai para o próprio painel (nunca
 * para o onboarding); quem não é nada vai para o onboarding.
 */
export async function destinoSemNegocio(userId: string): Promise<"/profissional" | "/painel/onboarding"> {
  const vinculo = await buscarVinculoDoProfissional(userId);
  return vinculo ? "/profissional" : "/painel/onboarding";
}
