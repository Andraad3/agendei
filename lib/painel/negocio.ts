/**
 * Negócio do dono (painel). Consultas em `withOwner`: a RLS (policies de db/migrations/0002)
 * garante que o dono só enxerga e altera o próprio negócio. Sem import do Next.
 */
import { withOwner, type Sql } from "@/lib/db/client";

/** Colunas que o painel usa do negócio (nomes do banco). */
export type NegocioDoDono = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  min_notice_minutes: number;
  buffer_minutes: number;
  cancel_notice_minutes: number;
  bio: string | null;
  whatsapp: string | null;
  instagram: string | null;
  address: string | null;
  accent_color: string;
  photo_key: string | null;
  banner_key: string | null;
  banner_tint: string | null;
};

/** Slug público já usado por outro negócio (unique em businesses.slug). */
export class SlugEmUso extends Error {
  constructor() {
    super("Este endereço já está em uso.");
    this.name = "SlugEmUso";
  }
}

/** O dono já tem um negócio (índice único em businesses.owner_id; MVP: um por dono). */
export class DonoJaTemNegocio extends Error {
  constructor() {
    super("Este dono já tem um negócio.");
    this.name = "DonoJaTemNegocio";
  }
}

/** Negócio do dono `userId`, ou null se ele ainda não fez o onboarding. */
export async function buscarNegocioDoDono(userId: string, sql?: Sql): Promise<NegocioDoDono | null> {
  const linhas = await withOwner(
    userId,
    (tx) => tx<NegocioDoDono[]>`
      select id, name, slug, timezone, min_notice_minutes, buffer_minutes, cancel_notice_minutes,
             bio, whatsapp, instagram, address, accent_color, photo_key, banner_key, banner_tint
      from public.businesses
      where owner_id = app.current_user_id()
      order by created_at asc
      limit 1`,
    sql,
  );
  return linhas[0] ?? null;
}

export type DadosNovoNegocio = {
  name: string;
  slug: string;
  timezone: string;
  /** Se presente, cria também o próprio dono como primeiro profissional (na mesma transação). */
  profissionalDono?: { nome: string; email: string | null };
};

/** Cria o negócio do dono e, opcionalmente, o profissional do próprio dono. Tudo ou nada. */
export async function criarNegocio(
  userId: string,
  dados: DadosNovoNegocio,
  sql?: Sql,
): Promise<{ id: string }> {
  try {
    return await withOwner(
      userId,
      async (tx) => {
        const [negocio] = await tx<{ id: string }[]>`
          insert into public.businesses (owner_id, name, slug, timezone)
          values (app.current_user_id(), ${dados.name}, ${dados.slug}, ${dados.timezone})
          returning id`;
        if (dados.profissionalDono) {
          await tx`
            insert into public.staff (business_id, name, email, active)
            values (${negocio.id}::uuid, ${dados.profissionalDono.nome}, ${dados.profissionalDono.email}, true)`;
        }
        return negocio;
      },
      sql,
    );
  } catch (err) {
    throw traduzirErroDeNegocio(err);
  }
}

export type DadosConfiguracoesNegocio = {
  name: string;
  timezone: string;
  minNoticeMinutes: number;
  bufferMinutes: number;
  cancelNoticeMinutes: number;
  bio?: string | null;
  whatsapp?: string | null;
  instagram?: string | null;
  address?: string | null;
  accentColor?: string;
};

/** Atualiza as configurações. Devolve false se o negócio não é do dono (RLS, zero linhas). */
export async function atualizarNegocio(
  userId: string,
  businessId: string,
  dados: DadosConfiguracoesNegocio,
  sql?: Sql,
): Promise<boolean> {
  const linhas = await withOwner(
    userId,
    (tx) => tx<{ id: string }[]>`
      update public.businesses
         set name = ${dados.name},
             timezone = ${dados.timezone},
             min_notice_minutes = ${dados.minNoticeMinutes},
             buffer_minutes = ${dados.bufferMinutes},
             cancel_notice_minutes = ${dados.cancelNoticeMinutes}
             , bio = ${dados.bio ?? null}
             , whatsapp = ${dados.whatsapp ?? null}
             , instagram = ${dados.instagram ?? null}
             , address = ${dados.address ?? null}
             , accent_color = ${dados.accentColor ?? "blue"}
       where id = ${businessId}::uuid
       returning id`,
    sql,
  ).catch((err: unknown) => {
    throw traduzirErroDeNegocio(err);
  });
  return linhas.length > 0;
}

/** Unique violations do negócio viram erros de domínio; o resto segue como estava. */
function traduzirErroDeNegocio(err: unknown): unknown {
  if (typeof err === "object" && err !== null && (err as { code?: unknown }).code === "23505") {
    const constraint = (err as { constraint_name?: unknown }).constraint_name;
    if (constraint === "businesses_slug_key") return new SlugEmUso();
    if (constraint === "businesses_owner_id_key") return new DonoJaTemNegocio();
  }
  return err;
}
