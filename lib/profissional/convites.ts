/**
 * Convites de profissional (E1): criar e revogar pelo dono, consultar e aceitar pelo link público.
 *
 * Quem fala com o banco:
 *   * criar, estado e revogar: withOwner (funções app.create_staff_invite, app.staff_access_status,
 *     app.revoke_staff_access);
 *   * enfileirar o e-mail: withWorker (a fila é do worker);
 *   * consultar e aceitar: withAnon (app.get_staff_invite, app.accept_staff_invite), porque quem
 *     abre o link ainda não tem sessão.
 */
import { withAnon, withOwner, withWorker, pgHint, type Sql, type Tx } from "@/lib/db/client";
import { enqueue } from "@/lib/jobs/enqueue";
import {
  gerarTokenConvite,
  hashTokenConvite,
  montarLinkDoConvite,
  validadeDoConvite,
} from "./convite";

export type ConviteCriado = {
  inviteId: string;
  /** Link para copiar (WhatsApp) ou enviar. Só existe em memória: o banco tem o hash. */
  link: string;
  /** true se o e-mail foi enfileirado (o convite tem e-mail cadastrado). */
  emailEnfileirado: boolean;
};

/** Estado de acesso de um profissional, como o painel do dono mostra. */
export type EstadoDeAcesso = "com-acesso" | "convite-enviado" | "sem-acesso";

/**
 * Cria um convite novo para o profissional (invalida os pendentes) e, se `enviarEmail`, enfileira
 * o e-mail. O link sai na resposta para o dono copiar.
 */
export async function criarConviteDoProfissional(
  donoId: string,
  staffId: string,
  appUrl: string,
  opcoes: { enviarEmail: boolean },
  sql?: Sql,
): Promise<ConviteCriado> {
  const token = gerarTokenConvite();
  const link = montarLinkDoConvite(appUrl, token);
  const expiraEm = validadeDoConvite(new Date());

  const { inviteId, staffName, businessName, email } = await withOwner(
    donoId,
    async (tx) => {
      const [linha] = await tx<{ id: string }[]>`
        select app.create_staff_invite(${staffId}::uuid, ${hashTokenConvite(token)}::text, ${expiraEm}::timestamptz) as id`;
      const [dados] = await tx<{ staff_name: string; email: string; business_name: string }[]>`
        select s.name as staff_name, s.email, b.name as business_name
        from public.staff s
        join public.businesses b on b.id = s.business_id
        where s.id = ${staffId}::uuid`;
      return {
        inviteId: linha.id,
        staffName: dados.staff_name,
        businessName: dados.business_name,
        email: dados.email,
      };
    },
    sql,
  );

  if (!opcoes.enviarEmail) {
    return { inviteId, link, emailEnfileirado: false };
  }

  // O e-mail é enfileirado à parte: se a fila falhar, o convite já existe e o link segue válido
  // para o dono copiar. Quem chama mostra o aviso quando emailEnfileirado é false.
  const emailEnfileirado = await withWorker(
    (tx) =>
      enqueue(tx as unknown as Sql, {
        type: "send_staff_invite",
        payload: { to: email, staffName, businessName, link },
        idempotencyKey: `staff-invite:${inviteId}`,
      }),
    sql,
  ).then(
    () => true,
    () => false,
  );

  return { inviteId, link, emailEnfileirado };
}

/** Estado de acesso de cada profissional do negócio (dono). Chave: staff_id. */
export async function estadosDeAcesso(donoId: string, businessId: string, sql?: Sql): Promise<Map<string, EstadoDeAcesso>> {
  const linhas = await withOwner(
    donoId,
    (tx) => tx<{ staff_id: string; has_account: boolean; invite_pending: boolean }[]>`
      select staff_id, has_account, invite_pending from app.staff_access_status(${businessId}::uuid)`,
    sql,
  );
  const mapa = new Map<string, EstadoDeAcesso>();
  for (const linha of linhas) {
    mapa.set(linha.staff_id, linha.has_account ? "com-acesso" : linha.invite_pending ? "convite-enviado" : "sem-acesso");
  }
  return mapa;
}

/** Tira o acesso do profissional (e as sessões da conta, se ela não for dona de nada). */
export async function revogarAcessoDoProfissional(donoId: string, staffId: string, sql?: Sql): Promise<void> {
  await withOwner(
    donoId,
    (tx) => tx`select app.revoke_staff_access(${staffId}::uuid)`,
    sql,
  );
}

/** O que a página do convite mostra. */
export type ConviteAberto = {
  staffName: string;
  businessName: string;
  email: string;
  /** Se já existe conta com este e-mail: a página pede a senha em vez de criar uma. */
  contaExiste: boolean;
};

/** Dados do convite pelo token, ou `null` se ele não existe, expirou, foi usado ou já tem conta. */
export async function buscarConvite(token: string, sql?: Sql): Promise<ConviteAberto | null> {
  const linhas = await withAnon(
    (tx: Tx) => tx<
      { staff_name: string; business_name: string; invite_email: string; account_exists: boolean }[]
    >`
      select staff_name, business_name, invite_email, account_exists
      from app.get_staff_invite(${hashTokenConvite(token)}::text)`,
    sql,
  );
  const linha = linhas[0];
  if (!linha) return null;
  return {
    staffName: linha.staff_name,
    businessName: linha.business_name,
    email: linha.invite_email,
    contaExiste: linha.account_exists,
  };
}

/** Motivos de falha ao aceitar, para a mensagem certa na tela. */
export type MotivoAceite = "invite_invalid" | "email_mismatch" | "already_staff" | "account_not_found";

/**
 * Aceita o convite para a conta `userId` (o servidor já autenticou ou criou a conta). Devolve o
 * id do profissional, ou o motivo da recusa (hint do banco).
 */
export async function aceitarConvite(
  token: string,
  userId: string,
  sql?: Sql,
): Promise<{ ok: true; staffId: string } | { ok: false; motivo: MotivoAceite }> {
  try {
    const [linha] = await withAnon(
      (tx) => tx<{ id: string }[]>`
        select app.accept_staff_invite(${hashTokenConvite(token)}::text, ${userId}::uuid) as id`,
      sql,
    );
    return { ok: true, staffId: linha.id };
  } catch (err) {
    const hint = pgHint(err);
    if (hint === "invite_invalid" || hint === "email_mismatch" || hint === "already_staff" || hint === "account_not_found") {
      return { ok: false, motivo: hint };
    }
    throw err;
  }
}
