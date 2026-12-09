// Etapa 3.1: status da visita calculado na leitura (não gravado).
// "Realizada" = concluída (concluida_em preenchido).
// "Atrasada"  = não concluída e data agendada anterior a hoje.
// "Agendada"  = não concluída e data agendada >= hoje.

export type VisitaStatus = "realizada" | "atrasada" | "agendada";

export function isVisitaCompleted(visita: { concluida_em?: string | null }): boolean {
  return Boolean(visita.concluida_em);
}

export function visitaScheduledDate(visita: { data_visita?: string | null }): Date | null {
  if (!visita.data_visita) return null;
  const parsed = new Date(visita.data_visita);
  if (Number.isNaN(parsed.getTime())) return null;
  parsed.setHours(0, 0, 0, 0);
  return parsed;
}

export function isVisitaOverdue(visita: { concluida_em?: string | null; data_visita?: string | null }): boolean {
  if (isVisitaCompleted(visita)) return false;
  const scheduled = visitaScheduledDate(visita);
  if (!scheduled) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return scheduled.getTime() < today.getTime();
}

export function getVisitaStatus(visita: { concluida_em?: string | null; data_visita?: string | null }): VisitaStatus {
  if (isVisitaCompleted(visita)) return "realizada";
  if (isVisitaOverdue(visita)) return "atrasada";
  return "agendada";
}

// "passada" no sentido de concluída ou data anterior a hoje (para filtros legados).
export function isVisitaPast(visita: { concluida_em?: string | null; data_visita?: string | null }): boolean {
  return isVisitaCompleted(visita) || isVisitaOverdue(visita);
}