/**
 * Fórmula única de frequência (Etapa 2).
 *
 * Regras decididas em docs/etapa-2-decisoes.md:
 * - numerador: membros presentes congelados na reunião;
 * - denominador: membros ativos congelados na reunião;
 * - visitas e recitativos nunca entram na % nem na média de membros;
 * - % do período: soma dos presentes ÷ soma dos ativos;
 * - ativos = 0 mostra "—", não 0%.
 */

export type PeriodoFrequencia = "1m" | "3m" | "1y";

export const PERIODO_PADRAO: PeriodoFrequencia = "3m";

export const PERIODO_LABEL: Record<PeriodoFrequencia, string> = {
  "1m": "último mês",
  "3m": "últimos 3 meses",
  "1y": "todo período",
};

export type ReuniaoFrequencia = {
  data: string;
  numero_visitas?: number | null;
  recitativos_individuais?: number | null;
  membros_presentes?: number | null;
  membros_ativos_no_registro?: number | null;
};

export type ResumoFrequencia = {
  reunioes: number;
  presentes: number;
  ativos: number;
  /** null quando não há membros ativos no denominador, ou nenhuma reunião. */
  percentual: number | null;
  /** null quando não há reuniões no período. */
  mediaMembros: number | null;
  visitas: number;
  recitativos: number;
};

/** Data de corte (YYYY-MM-DD) do período, ou null para "todo período". */
export function cortePeriodo(periodo: PeriodoFrequencia, hoje = new Date()): string | null {
  if (periodo === "1y") return null;
  const meses = periodo === "1m" ? 1 : 3;
  const corte = new Date(hoje.getFullYear(), hoje.getMonth() - meses, hoje.getDate());
  const yyyy = corte.getFullYear();
  const mm = String(corte.getMonth() + 1).padStart(2, "0");
  const dd = String(corte.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function filtrarPorPeriodo<T extends { data: string }>(
  reunioes: T[],
  periodo: PeriodoFrequencia,
  hoje = new Date(),
): T[] {
  const corte = cortePeriodo(periodo, hoje);
  if (!corte) return reunioes;
  return reunioes.filter((reuniao) => reuniao.data >= corte);
}

/** % de uma reunião ou de um período. Nunca passa de 100. */
export function percentualFrequencia(presentes: number, ativos: number): number | null {
  if (ativos <= 0) return null;
  const valor = Math.round((presentes / ativos) * 100);
  return Math.max(0, Math.min(100, valor));
}

export function formatarPercentual(valor: number | null): string {
  return valor === null ? "—" : `${valor}%`;
}

export type ContagemCongelada = { presentes: number; ativos: number };

/**
 * Números que a reunião guarda no salvamento.
 * `ativos` é o total de membros ativos do grupo no dia do salvamento.
 */
export function contagemCongelada(presentes: number, membrosAtivos: number): ContagemCongelada {
  return {
    presentes: Math.max(0, presentes),
    ativos: Math.max(0, membrosAtivos),
  };
}

export function resumoFrequencia(
  reunioes: ReuniaoFrequencia[],
  periodo: PeriodoFrequencia = PERIODO_PADRAO,
  hoje = new Date(),
): ResumoFrequencia {
  const doPeriodo = filtrarPorPeriodo(reunioes, periodo, hoje);

  let presentes = 0;
  let ativos = 0;
  let visitas = 0;
  let recitativos = 0;

  for (const reuniao of doPeriodo) {
    presentes += reuniao.membros_presentes ?? 0;
    ativos += reuniao.membros_ativos_no_registro ?? 0;
    visitas += reuniao.numero_visitas ?? 0;
    recitativos += reuniao.recitativos_individuais ?? 0;
  }

  return {
    reunioes: doPeriodo.length,
    presentes,
    ativos,
    percentual: percentualFrequencia(presentes, ativos),
    mediaMembros: doPeriodo.length ? Math.round(presentes / doPeriodo.length) : null,
    visitas,
    recitativos,
  };
}
