import { z } from "zod";

export const staffSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do profissional").max(80, "Nome muito longo"),
  email: z
    .string()
    .trim()
    .max(254)
    .refine((value) => value === "" || z.email().safeParse(value).success, {
      message: "E-mail inválido",
    })
    .transform((value) => (value === "" ? null : value)),
  active: z.boolean(),
  serviceIds: z.array(z.uuid("Serviço inválido")).max(100),
});

export type StaffInput = z.output<typeof staffSchema>;
