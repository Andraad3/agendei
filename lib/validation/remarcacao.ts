import { z } from "zod";
import { profissionalSchema } from "./booking";

/**
 * Dados do formulário de remarcação (T7). Mesma forma dos campos da reserva: o horário
 * escolhido, o dia local e os profissionais que podem atender esse horário.
 */
const DIA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const remarcacaoSchema = z.object({
  dia: z.string().regex(DIA_REGEX, "Dia inválido"),
  inicio: z.iso.datetime({ offset: true, message: "Horário inválido" }),
  profissional: profissionalSchema,
  candidatos: z.array(z.uuid()).min(1, "Horário sem profissional disponível"),
});

export type DadosRemarcacao = z.infer<typeof remarcacaoSchema>;

/** Converte o FormData do formulário de remarcação (`candidatos` separado por vírgula). */
export function lerFormularioRemarcacao(form: FormData) {
  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor : "";
  };
  return remarcacaoSchema.safeParse({
    dia: texto("dia"),
    inicio: texto("inicio"),
    profissional: texto("profissional"),
    candidatos: texto("candidatos")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id.length > 0),
  });
}
