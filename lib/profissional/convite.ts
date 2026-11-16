/**
 * Regras do convite de profissional (E1). Funções puras: o relógio entra por parâmetro e o
 * banco fica em lib/profissional/convites.ts.
 *
 * O token tem 32 bytes aleatórios (base64url, 43 caracteres). O banco guarda só o sha256 dele em
 * hex (staff_invites.token_hash, 64 caracteres), como as sessões: o token em claro existe no
 * link e no job de e-mail, e nunca em tabela de convite.
 */
import { createHash, randomBytes } from "node:crypto";

/** Validade do convite. Única constante do domínio: a migration não repete este número. */
export const CONVITE_VALIDADE_DIAS = 7;

const MILISSEGUNDOS_POR_DIA = 24 * 60 * 60 * 1000;
const TAMANHO_TOKEN_BYTES = 32;
const TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/;

/** Token novo, em base64url. */
export function gerarTokenConvite(): string {
  return randomBytes(TAMANHO_TOKEN_BYTES).toString("base64url");
}

/** Forma do token: token malformado nem chega ao banco. */
export function tokenDeConviteValido(token: string): boolean {
  return TOKEN_REGEX.test(token);
}

/** sha256 do token em hex (64 caracteres): o valor que vai para staff_invites.token_hash. */
export function hashTokenConvite(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Instante em que o convite deixa de valer, a partir de `agora`. */
export function validadeDoConvite(agora: Date): Date {
  return new Date(agora.getTime() + CONVITE_VALIDADE_DIAS * MILISSEGUNDOS_POR_DIA);
}

/** Link do convite: `${APP_URL}/convite/<token>`, sem barra dupla. */
export function montarLinkDoConvite(appUrl: string, token: string): string {
  return `${appUrl.replace(/\/+$/, "")}/convite/${token}`;
}
