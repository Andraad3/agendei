import { z } from "zod";
import { isReservedSlug } from "@/lib/slug";
import { timeZoneSchema } from "./common";

/** Slug público: minúsculas, números e hífens, sem hífen nas pontas. */
export const slugSchema = z
  .string()
  .trim()
  .min(3, "O endereço precisa ter pelo menos 3 caracteres")
  .max(40, "O endereço pode ter no máximo 40 caracteres")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use só letras minúsculas, números e hífens")
  .refine((slug) => !isReservedSlug(slug), {
    message: "Este endereço é reservado. Escolha outro",
  });

export const onboardingSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome do negócio").max(80, "Nome muito longo"),
    slug: slugSchema,
    timezone: timeZoneSchema,
    createOwnerAsStaff: z.boolean(),
    ownerName: z.string().trim().max(80, "Nome muito longo"),
  })
  .superRefine((value, ctx) => {
    if (value.createOwnerAsStaff && value.ownerName.length < 2) {
      ctx.addIssue({
        code: "custom",
        path: ["ownerName"],
        message: "Informe seu nome para cadastrar você como profissional",
      });
    }
  });

export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const businessSettingsSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do negócio").max(80, "Nome muito longo"),
  timezone: timeZoneSchema,
  minNoticeMinutes: z.coerce
    .number({ error: "Informe um número" })
    .int("Use minutos inteiros")
    .min(0, "Não pode ser negativo")
    .max(60 * 24 * 14, "Máximo de 14 dias"),
  bufferMinutes: z.coerce
    .number({ error: "Informe um número" })
    .int("Use minutos inteiros")
    .min(0, "Não pode ser negativo")
    .max(240, "Máximo de 240 minutos"),
  cancelNoticeMinutes: z.coerce
    .number({ error: "Informe um número" })
    .int("Use minutos inteiros")
    .min(0, "Não pode ser negativo")
    .max(60 * 24 * 14, "Máximo de 14 dias"),
  bio: z.string().trim().max(160, "A bio pode ter no máximo 160 caracteres").optional().default(""),
  whatsapp: z.string().trim().optional().default(""),
  instagram: z.string().trim().optional().default(""),
  address: z.string().trim().max(200, "O endereço pode ter no máximo 200 caracteres").optional().default(""),
  accentColor: z.enum(["blue", "green", "purple", "orange", "pink", "teal"]).optional().default("blue"),
});

export type BusinessSettingsInput = z.infer<typeof businessSettingsSchema>;
