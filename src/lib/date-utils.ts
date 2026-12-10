/**
 * Faz parse de datas locais no formato YYYY-MM-DD (ou ISO com horário)
 * sem sofrer deslocamento de timezone.
 */
export const SAO_PAULO_TZ = "America/Sao_Paulo";

const getSaoPauloOffset = (dateUtc: Date): string => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SAO_PAULO_TZ,
    timeZoneName: "shortOffset",
  }).formatToParts(dateUtc);
  const tz = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT-3";
  const m = tz.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
  if (!m) return "-03:00";
  const sign = m[1];
  const hh = m[2].padStart(2, "0");
  const mm = (m[3] ?? "00").padStart(2, "0");
  return `${sign}${hh}:${mm}`;
};

import { format as dateFnsFormat } from "date-fns";
import { ptBR } from "date-fns/locale";

const parseLocalDate = (value: string): Date | null => {
  if (!value) return null;

  const normalized = value.includes("T") ? value.split("T")[0] : value;
  const [year, month, day] = normalized.split("-").map(Number);

  if (!year || !month || !day) return null;

  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Formata uma data local para exibição longa em português.
 */
export const formatDateLocal = (dateString: string): string => {
  const date = parseLocalDate(dateString);
  if (!date) return "Data inválida";

  return date.toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

/**
 * Formata uma data local para exibição curta em português.
 */
export const formatDateShort = (dateString: string): string => {
  const date = parseLocalDate(dateString);
  if (!date) return "--/--/----";

  return date.toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

/**
 * Converte uma data do formato Date para YYYY-MM-DD
 */
export const dateToString = (date: Date): string => {
  return date.toLocaleDateString("en-CA", { timeZone: SAO_PAULO_TZ });
};

/**
 * Converte um Date para o valor de input datetime-local em America/Sao_Paulo.
 */
export const toDatetimeLocalValue = (date: Date): string => {
  return date.toLocaleString("sv-SE", { timeZone: SAO_PAULO_TZ }).slice(0, 16).replace(" ", "T");
};

/**
 * Interpreta um valor datetime-local como horário de America/Sao_Paulo.
 */
export const formatInSaoPaulo = (date: Date, formatStr: string, options?: { locale?: any }): string => {
  const wall = new Date(date.toLocaleString("en-US", { timeZone: SAO_PAULO_TZ }));
  return dateFnsFormat(wall, formatStr, { locale: options?.locale ?? ptBR });
};

export const parseDatetimeLocalAsSaoPaulo = (value: string): Date => {
  const v = value.trim();
  if (!v) return new Date(NaN);
  const withSeconds = v.length === 16 ? `${v}:00` : v;
  const datePart = withSeconds.slice(0, 10);
  const probe = new Date(`${datePart}T12:00:00Z`);
  const offset = getSaoPauloOffset(probe);
  return new Date(`${withSeconds}${offset}`);
};
