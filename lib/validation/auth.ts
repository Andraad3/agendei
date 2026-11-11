import { z } from "zod";
import { emailSchema, senhaCadastroSchema } from "@/lib/auth/validation";

/** Formulário de cadastro: e-mail, senha e a confirmação (que precisa ser igual). */
export const cadastroFormSchema = z
  .object({
    email: emailSchema,
    senha: senhaCadastroSchema,
    confirmacao: z.string({ error: "Repita a senha." }),
  })
  .superRefine((valor, ctx) => {
    if (valor.senha !== valor.confirmacao) {
      ctx.addIssue({ code: "custom", path: ["confirmacao"], message: "As senhas não conferem." });
    }
  });

export type CadastroFormInput = z.infer<typeof cadastroFormSchema>;
