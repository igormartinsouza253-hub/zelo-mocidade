import { z } from "zod";

export const bibliaLivros: Record<string, number> = {
  "Gênesis": 50, "Êxodo": 40, "Levítico": 27, "Números": 36, "Deuteronômio": 34,
  "Josué": 24, "Juízes": 21, "Rute": 4, "1 Samuel": 31, "2 Samuel": 24,
  "1 Reis": 22, "2 Reis": 25, "1 Crônicas": 29, "2 Crônicas": 36, "Esdras": 10,
  "Neemias": 13, "Ester": 10, "Jó": 42, "Salmos": 150, "Provérbios": 31,
  "Eclesiastes": 12, "Cantares": 8, "Isaías": 66, "Jeremias": 52, "Lamentações": 5,
  "Ezequiel": 48, "Daniel": 12, "Oséias": 14, "Joel": 3, "Amós": 9,
  "Obadias": 1, "Jonas": 4, "Miquéias": 7, "Naum": 3, "Habacuque": 3,
  "Sofonias": 3, "Ageu": 2, "Zacarias": 14, "Malaquias": 4,
  "Mateus": 28, "Marcos": 16, "Lucas": 24, "João": 21, "Atos": 28,
  "Romanos": 16, "1 Coríntios": 16, "2 Coríntios": 13, "Gálatas": 6, "Efésios": 6,
  "Filipenses": 4, "Colossenses": 4, "1 Tessalonicenses": 5, "2 Tessalonicenses": 3,
  "1 Timóteo": 6, "2 Timóteo": 4, "Tito": 3, "Filemom": 1, "Hebreus": 13,
  "Tiago": 5, "1 Pedro": 5, "2 Pedro": 3, "1 João": 5, "2 João": 1,
  "3 João": 1, "Judas": 1, "Apocalipse": 22,
};

export const validarReferenciabiblica = (referencia: string) => {
  const regex = /^(.+?)\s+(\d+):(\d+)$/;
  const match = referencia.match(regex);
  if (!match) return false;
  const [, livro, capitulo, versiculo] = match;
  const capituloNum = parseInt(capitulo);
  const versiculoNum = parseInt(versiculo);
  if (!bibliaLivros[livro]) return false;
  if (capituloNum < 1 || capituloNum > bibliaLivros[livro]) return false;
  if (versiculoNum < 1) return false;
  return true;
};

export const reuniaoSchema = z.object({
  data: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida")
    .refine((date) => {
      const meetingDate = new Date(date);
      const minDate = new Date("2000-01-01");
      const maxDate = new Date();
      maxDate.setFullYear(maxDate.getFullYear() + 1);
      return meetingDate >= minDate && meetingDate <= maxDate;
    }, "Data deve estar entre 2000 e um ano no futuro"),
  tema: z.string().trim().max(200, "Tema deve ter no máximo 200 caracteres").optional(),
  observacoes: z.string().trim().max(1000, "Observações devem ter no máximo 1000 caracteres").optional(),
  quem_atendeu: z.string().trim().max(200, "Quem Atendeu deve ter no máximo 200 caracteres").optional(),
  palavra_referencia: z
    .string()
    .trim()
    .refine((val) => !val || validarReferenciabiblica(val), "Referência bíblica inválida. Use o formato: Livro Capítulo:Versículo (ex: Salmos 23:1)")
    .optional(),
});