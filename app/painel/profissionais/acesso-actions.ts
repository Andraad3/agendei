"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireNegocio } from "../_lib/guards";
import { formText } from "@/lib/validation/common";
import { criarConviteDoProfissional, revogarAcessoDoProfissional } from "@/lib/profissional/convites";
import type { AcessoState } from "./acesso-estado";


const APP_URL = () => process.env.APP_URL ?? "http://localhost:3000";

/** Envia o convite por e-mail e devolve o link (para copiar, se o e-mail falhar). */
export async function convidarProfissional(_previous: AcessoState, formData: FormData): Promise<AcessoState> {
  return criarConvite(formData, { enviarEmail: true });
}

/** Gera um link novo, sem e-mail (para mandar pelo WhatsApp). O link anterior deixa de valer. */
export async function gerarLinkDoConvite(_previous: AcessoState, formData: FormData): Promise<AcessoState> {
  return criarConvite(formData, { enviarEmail: false });
}

async function criarConvite(formData: FormData, opcoes: { enviarEmail: boolean }): Promise<AcessoState> {
  const { userId } = await requireNegocio();
  const staffId = z.uuid().safeParse(formText(formData, "staffId"));
  if (!staffId.success) return { ok: false, message: "Profissional inválido." };
  try {
    const convite = await criarConviteDoProfissional(userId, staffId.data, APP_URL(), opcoes);
    revalidatePath("/painel/profissionais");
    const aviso = opcoes.enviarEmail && !convite.emailEnfileirado
      ? " O e-mail não pôde ser enviado agora: copie o link e mande pelo WhatsApp."
      : "";
    return {
      ok: true,
      message: opcoes.enviarEmail ? `Convite enviado.${aviso}` : "Link novo gerado. O link anterior não vale mais.",
      link: convite.link,
      emailEnfileirado: convite.emailEnfileirado,
    };
  } catch (err) {
    return { ok: false, message: mensagemDoConvite(err) };
  }
}

/** Revoga o acesso do profissional (ele perde o painel e as sessões dessa conta são apagadas). */
export async function revogarAcesso(_previous: AcessoState, formData: FormData): Promise<AcessoState> {
  const { userId } = await requireNegocio();
  const staffId = z.uuid().safeParse(formText(formData, "staffId"));
  if (!staffId.success) return { ok: false, message: "Profissional inválido." };
  try {
    await revogarAcessoDoProfissional(userId, staffId.data);
  } catch {
    return { ok: false, message: "Não foi possível revogar o acesso." };
  }
  revalidatePath("/painel/profissionais");
  return { ok: true, message: "Acesso revogado." };
}

/** Mensagem do banco (hint estável) para o dono. Erro desconhecido vira mensagem genérica. */
function mensagemDoConvite(err: unknown): string {
  const hint = typeof err === "object" && err !== null ? (err as { hint?: unknown }).hint : undefined;
  if (hint === "staff_without_email") return "Cadastre o e-mail do profissional antes de convidá-lo.";
  if (hint === "already_linked") return "Este profissional já tem acesso ao painel.";
  if (hint === "not_owner") return "Profissional não encontrado.";
  return "Não foi possível criar o convite. Tente de novo.";
}
