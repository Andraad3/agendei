import { z } from "zod";

/**
 * Schemas da reserva pública (T4). Usados no servidor (Server Action) e no cliente
 * (mensagens de erro do formulário). Função pura: sem banco, sem Next.
 */

export const SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DIA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Dados do cliente (sem login). Telefone: 10 a 13 dígitos, com DDD. */
export const dadosClienteSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, "Informe seu nome")
    .max(120, "Nome muito longo"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Informe seu e-mail")
    .max(160, "E-mail muito longo")
    .pipe(z.email("Informe um e-mail válido")),
  telefone: z
    .string()
    .trim()
    .min(1, "Informe o telefone com DDD")
    .regex(/^\+?[\d\s()-]+$/, "Telefone deve conter só números")
    .refine((valor) => {
      const digitos = valor.replace(/\D/g, "").length;
      return digitos >= 10 && digitos <= 13;
    }, "Informe o telefone com DDD"),
});

export type DadosCliente = z.infer<typeof dadosClienteSchema>;

/** Campo `profissional` da URL e do formulário: um id ou "any" (qualquer profissional). */
export const profissionalSchema = z.union([z.literal("any"), z.uuid()]);

/**
 * Dados de uma reserva vindos do formulário. `candidatos` são os profissionais que
 * podem atender o slot escolhido (`slot.staffIds`), em ordem; com um profissional
 * específico, é a lista de um item só.
 */
export const reservaSchema = z.object({
  slug: z.string().regex(SLUG_REGEX, "Página inválida"),
  servicoId: z.uuid("Serviço inválido"),
  profissional: profissionalSchema,
  dia: z.string().regex(DIA_REGEX, "Dia inválido"),
  inicio: z.iso.datetime({ offset: true, message: "Horário inválido" }),
  candidatos: z.array(z.uuid()).min(1, "Horário sem profissional disponível"),
  cliente: dadosClienteSchema,
});

export type DadosReserva = z.infer<typeof reservaSchema>;

/**
 * Converte o FormData do formulário de reserva no objeto validado.
 * `staffIds` chega como lista separada por vírgula (vazia para profissional específico).
 */
export function lerFormularioReserva(form: FormData) {
  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor : "";
  };
  const candidatos = texto("staffIds")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);

  return reservaSchema.safeParse({
    slug: texto("slug"),
    servicoId: texto("servicoId"),
    profissional: texto("profissional"),
    dia: texto("dia"),
    inicio: texto("inicio"),
    candidatos,
    cliente: {
      nome: texto("nome"),
      email: texto("email"),
      telefone: texto("telefone"),
    },
  });
}

/**
 * Parâmetros de busca da página pública, validados. Valores inválidos viram `undefined`
 * (a página volta ao passo anterior em vez de quebrar).
 */
export const dia = (valor: string | undefined) => {
  if (!valor || !DIA_REGEX.test(valor)) return undefined;
  // Date.parse rola 30/02 para março: a ida e volta garante que a data existe.
  const data = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor ? valor : undefined;
};

export const instante = (valor: string | undefined) => {
  const parsed = z.iso.datetime({ offset: true }).safeParse(valor);
  return parsed.success ? parsed.data : undefined;
};
