/** Estado das ações de acesso (fora do módulo "use server", que só pode exportar funções). */
export type AcessoState = {
  ok: boolean;
  message?: string;
  link?: string;
  /** false quando o convite foi criado mas o e-mail não foi enfileirado (o link segue válido). */
  emailEnfileirado?: boolean;
};

export const acessoIdle: AcessoState = { ok: false };
