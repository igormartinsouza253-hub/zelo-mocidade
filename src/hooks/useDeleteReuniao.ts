import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";

/** Remove a reunião e as presenças dela. Sempre filtra pelo grupo ativo. */
export async function deleteReuniaoById(id: string, groupId: string | null | undefined) {
  if (!id) throw new Error("missing_reuniao_id");
  if (!groupId) throw new Error("missing_group_id");

  const { error: presencasError } = await supabase
    .from("presencas")
    .delete()
    .eq("reuniao_id", id)
    .eq("group_id", groupId);
  if (presencasError) throw presencasError;

  const { data: removidas, error: reuniaoError } = await supabase
    .from("reunioes")
    .delete()
    .eq("id", id)
    .eq("group_id", groupId)
    .select("id");
  if (reuniaoError) throw reuniaoError;
  // Sem linha removida o banco recusou (RLS) ou a reunião já não existe.
  if (!removidas || removidas.length === 0) throw new Error("reuniao_nao_excluida");
}

/**
 * Caminho único de exclusão de reunião.
 * Mostra toast de sucesso e de erro, para nunca falhar em silêncio.
 */
export function useDeleteReuniao(onDeleted?: (id: string) => void) {
  const [deleting, setDeleting] = useState(false);
  const queryClient = useQueryClient();

  const deleteReuniao = useCallback(
    async (id: string, groupId: string | null | undefined) => {
      setDeleting(true);
      try {
        await deleteReuniaoById(id, groupId);
        toast.success("Reunião excluída com sucesso.");
        // Etapa 6.1: invalida cache compartilhado.
        queryClient.invalidateQueries({ queryKey: queryKeys.reunioes(groupId ?? null) });
        onDeleted?.(id);
        return true;
      } catch (error) {
        console.error("Erro ao excluir reunião:", error);
        toast.error("Erro ao excluir reunião. Tente novamente.");
        return false;
      } finally {
        setDeleting(false);
      }
    },
    [onDeleted, queryClient],
  );

  return { deleting, deleteReuniao };
}
