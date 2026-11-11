import { z } from "zod";

/** Limite de senha: 8 é o mínimo; o teto evita hash caro de entrada gigante (DoS). */
export const SENHA_MIN = 8;
export const SENHA_MAX = 1024;

/** E-mail normalizado: sem espaços e em minúsculas (é a chave de login). */
export const emailSchema = z
  .string({ error: "Informe seu e-mail." })
  .trim()
  .toLowerCase()
  .max(254, { error: "E-mail muito longo." })
  .pipe(z.email({ error: "E-mail inválido." }));

/** Senha de cadastro: pelo menos 8 caracteres. */
export const senhaCadastroSchema = z
  .string({ error: "Informe uma senha." })
  .min(SENHA_MIN, { error: `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.` })
  .max(SENHA_MAX, { error: "Senha muito longa." });

/** Senha de login: qualquer tamanho (não revela a regra de cadastro). */
export const senhaLoginSchema = z
  .string({ error: "Informe sua senha." })
  .min(1, { error: "Informe sua senha." })
  .max(SENHA_MAX, { error: "Senha inválida." });

export const cadastroSchema = z.object({
  email: emailSchema,
  senha: senhaCadastroSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  senha: senhaLoginSchema,
});

export type CadastroInput = z.infer<typeof cadastroSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
