import { z } from "zod";

import { calculateAgeFromIso, isValidMonthDay } from "@/lib/dates";

export const membroSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(1, "Nome é obrigatório")
    .max(100, "Nome deve ter no máximo 100 caracteres"),
  data_nascimento: z
    .string()
    .optional()
    .refine((date) => {
      if (!date || date === "") return true;

      return calculateAgeFromIso(date) !== null;
    }, "Data de nascimento inválida"),
  data_aniversario: z
    .string()
    .optional()
    .refine(
      (date) => !date || date === "" || isValidMonthDay(date),
      "Formato de aniversário inválido (use MM-DD)",
    ),
  faixa_etaria: z.enum(["Crianças", "Meninos", "Meninas", "Moços", "Moças"], {
    errorMap: () => ({ message: "Selecione uma faixa etária" }),
  }),
  cargos: z.array(z.string()).max(10, "Máximo de 10 cargos permitidos"),
  telefone: z
    .string()
    .max(20, "Telefone muito longo")
    .optional()
    .or(z.literal("")),
  status_telefone: z.string().optional().or(z.literal("")),
  observacoes: z
    .string()
    .max(1000, "Observações devem ter no máximo 1000 caracteres")
    .optional()
    .or(z.literal("")),
});

export type MembroFormValues = z.infer<typeof membroSchema>;
