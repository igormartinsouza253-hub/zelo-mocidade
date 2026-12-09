import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";

export function useMembrosQuery(groupId: string | null) {
  return useQuery({
    queryKey: queryKeys.membros(groupId),
    enabled: !!groupId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("membros")
        .select("*")
        .eq("group_id", groupId as string);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useReunioesQuery(groupId: string | null) {
  return useQuery({
    queryKey: queryKeys.reunioes(groupId),
    enabled: !!groupId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reunioes")
        .select("*")
        .eq("group_id", groupId as string)
        .order("data", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useVisitasQuery(groupId: string | null) {
  return useQuery({
    queryKey: queryKeys.visitas(groupId),
    enabled: !!groupId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("visitas")
        .select("*")
        .eq("group_id", groupId as string);
      if (error) throw error;
      return data ?? [];
    },
  });
}