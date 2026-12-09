// Shared query keys for React Query (Etapa 6.1).
// One key per entity per group, so all screens read from the same cache.
export const queryKeys = {
  membros: (groupId: string | null) => ["membros", groupId] as const,
  reunioes: (groupId: string | null) => ["reunioes", groupId] as const,
  visitas: (groupId: string | null) => ["visitas", groupId] as const,
};