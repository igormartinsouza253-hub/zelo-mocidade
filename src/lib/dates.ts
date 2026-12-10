const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const isLeapYear = (year: number): boolean =>
  year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

const daysInMonth = (year: number, month: number): number => {
  if (month < 1 || month > 12) return 0;
  if (month === 2 && isLeapYear(year)) return 29;
  return DAYS_IN_MONTH[month - 1];
};

/**
 * Valida uma data de calendário real no formato YYYY-MM-DD.
 * Rejeita datas como 2026-02-31, que o construtor Date normalizaria.
 */
export const isValidIsoDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
};

/**
 * Valida aniversários sem ano, armazenados como MM-DD.
 * Usa 2000 (bissexto) como referência para aceitar 29 de fevereiro.
 */
export const isValidMonthDay = (value: string): boolean => {
  if (!/^\d{2}-\d{2}$/.test(value)) return false;
  const [month, day] = value.split("-").map(Number);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(2000, month);
};

/**
 * Calcula a idade em anos completos a partir de uma data YYYY-MM-DD válida.
 * Retorna null para datas inválidas, futuras ou com idade acima de 120 anos.
 */
export const calculateAgeFromIso = (isoDate: string): number | null => {
  if (!isValidIsoDate(isoDate)) return null;

  const [year, month, day] = isoDate.split("-").map(Number);
  const today = new Date();
  let age = today.getFullYear() - year;

  const hadBirthday =
    today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
  if (!hadBirthday) age -= 1;

  return age >= 0 && age <= 120 ? age : null;
};
