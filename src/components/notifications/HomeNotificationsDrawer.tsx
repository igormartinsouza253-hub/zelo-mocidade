import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Bell, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { useActiveGroup } from "@/hooks/useActiveGroup";

type NotificationRow = {
  id: string;
  title: string;
  message: string;
  created_at: string;
  read_at: string | null;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  group_id?: string | null;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
};

function saoPauloToday(): Date {
  const str = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [y, m, d] = str.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setHours(0, 0, 0, 0);
  return date;
}

function recomputeBirthdayTitle(item: NotificationRow): string {
  if (item.entity_type !== "birthday") return item.title;
  const meta = (item.metadata ?? null) as { date?: string; member_name?: string; offset_days?: number } | null;
  const memberName = meta?.member_name || "";
  let offset: number;
  if (typeof meta?.offset_days === "number") {
    offset = meta.offset_days;
  } else {
    const dateStr = meta?.date;
    if (!dateStr) return item.title;
    const parts = dateStr.split("/");
    if (parts.length !== 3) return item.title;
    const birthday = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
    birthday.setHours(0, 0, 0, 0);
    offset = Math.round((birthday.getTime() - saoPauloToday().getTime()) / 86400000);
  }
  if (offset === 0) return `Hoje é aniversário de ${memberName}! 🎂`;
  if (offset === 1) return `Amanhã é aniversário de ${memberName}! 🎂`;
  if (offset === -1) return `Ontem foi aniversário de ${memberName}! 🎂`;
  if (offset > 1) return `Em ${offset} dias é aniversário de ${memberName}! 🎂`;
  if (offset < -1) return `Há ${Math.abs(offset)} dias foi aniversário de ${memberName}! 🎂`;
  return item.title;
}

function formatCreatedAt(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  }
  return format(d, "d 'de' MMM.", { locale: ptBR });
}

function resolveNotificationHref(item: NotificationRow) {
  if (item.entity_type === "user_feedback") return "/configuracoes/super-admin";
  if (item.entity_type === "group_join_request") {
    return "/grupo/info";
  }

  if (item.entity_type === "nota" && item.entity_id) {
    return `/notas/editar/${encodeURIComponent(item.entity_id)}`;
  }

  if (item.entity_type === "evento" && item.entity_id) {
    return `/calendario?eventId=${encodeURIComponent(item.entity_id)}`;
  }

  if (item.entity_type === "visita" && item.entity_id) {
    return `/visitas/${encodeURIComponent(item.entity_id)}`;
  }

  if (item.entity_type === "birthday" || item.entity_type?.startsWith("absence_")) {
    return `/notificacoes/abrir?id=${encodeURIComponent(item.id)}`;
  }

  return "/configuracoes?section=notifications";
}

function SwipeNotificationItem({
  item,
  onOpen,
  onDelete,
}: {
  item: NotificationRow;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [startX, setStartX] = useState<number | null>(null);
  const [deltaX, setDeltaX] = useState(0);

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    setStartX(event.clientX);
    setDeltaX(0);
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (startX === null) return;
    const nextDelta = event.clientX - startX;
    setDeltaX(Math.max(-120, Math.min(120, nextDelta)));
  };

  const handlePointerEnd = () => {
    if (Math.abs(deltaX) > 72) {
      onDelete(item.id);
      setStartX(null);
      setDeltaX(0);
      return;
    }

    if (Math.abs(deltaX) < 12) {
      onOpen(item.id);
    }

    setStartX(null);
    setDeltaX(0);
  };

  const createdLabel = formatCreatedAt(item.created_at);
  const displayTitle = recomputeBirthdayTitle(item);

  return (
    <div className="relative overflow-hidden rounded-xl border border-border">
      <div className="absolute inset-y-0 right-0 flex items-center pr-3 text-destructive">
        <Trash2 className="h-4 w-4" />
      </div>

      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={{ transform: `translateX(${deltaX}px)` }}
        className="relative z-10 w-full bg-card px-3 py-3 text-left transition-transform"
      >
        <div className="mb-1 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">{displayTitle}</p>
          {!item.read_at && (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
              Nova
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{item.message}</p>
        <p className="mt-1 text-[11px] text-muted-foreground">{createdLabel}</p>
      </button>
    </div>
  );
}

export function HomeNotificationsDrawer({ open, onOpenChange, userId }: Props) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { activeGroupId } = useActiveGroup();
  const [loading, setLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read_at).length,
    [notifications],
  );

  const loadNotifications = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("notifications")
        .select("id, title, message, created_at, read_at, entity_type, entity_id, metadata, group_id")
        .eq("user_id", userId)
        .gte("created_at", new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString())
        .order("created_at", { ascending: false })
        .limit(50);
      if (activeGroupId) query = query.or(`group_id.eq.${activeGroupId},group_id.is.null`);
      const { data, error } = await query;

      if (error) throw error;
      setNotifications(((data as any[]) ?? []) as NotificationRow[]);
    } catch (error) {
      console.error("[HomeNotificationsDrawer] loadNotifications", error);
      toast.error("Não foi possível carregar notificações.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId, activeGroupId]);

  const markAsRead = async (id: string) => {
    const nowIso = new Date().toISOString();
    setNotifications((prev) => prev.map((item) => (item.id === id ? { ...item, read_at: nowIso } : item)));

    const { error } = await supabase.from("notifications").update({ read_at: nowIso } as any).eq("id", id);
    if (error) {
      console.error("[HomeNotificationsDrawer] markAsRead", error);
      void loadNotifications();
    }
  };

  const handleOpenItem = async (id: string) => {
    const item = notifications.find((row) => row.id === id);
    if (!item) return;

    if (!item.read_at) {
      await markAsRead(item.id);
    }

    onOpenChange(false);
    navigate(resolveNotificationHref(item));
  };

  const handleDeleteItem = async (id: string) => {
    const previous = notifications;
    setNotifications((prev) => prev.filter((item) => item.id !== id));

    const { error } = await supabase.from("notifications").delete().eq("id", id);
    if (error) {
      console.error("[HomeNotificationsDrawer] delete", error);
      setNotifications(previous);
      toast.error("Não foi possível excluir a notificação.");
      return;
    }

    toast.success("Notificação excluída.");
  };

  const notificationsContent = (
    <>
      <div className="space-y-2 overflow-y-auto px-3 pb-3">
        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando notificações...</p>
        ) : notifications.length === 0 ? (
          <p className="text-sm text-muted-foreground">Você ainda não possui notificações.</p>
        ) : (
          notifications.map((item) => (
            <SwipeNotificationItem
              key={item.id}
              item={item}
              onOpen={handleOpenItem}
              onDelete={handleDeleteItem}
            />
          ))
        )}
      </div>

      {!loading && notifications.length > 0 ? (
        <div className="border-t border-border/70 p-3">
          <Button type="button" variant="outline" className="w-full" onClick={() => navigate("/configuracoes?section=notifications")}>
            Ver central completa
          </Button>
        </div>
      ) : null}
    </>
  );

  if (!isMobile) {
    if (!open) return null;

    return (
      <div className="fixed right-[18px] top-[62px] z-50 w-[22rem] overflow-hidden rounded-2xl border border-border/70 bg-popover text-popover-foreground shadow-[var(--shadow-elevated)]">
        <div className="flex items-start gap-3 border-b border-border/70 px-4 py-3">
          <Bell className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">Notificações</h2>
              {unreadCount > 0 ? (
                <span className="ml-auto rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
                  {unreadCount} nova{unreadCount === 1 ? "" : "s"}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Clique para abrir. Arraste para excluir.</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Fechar notificações"
          >
            Esc
          </button>
        </div>
        <div className="max-h-[min(62vh,32rem)] overflow-y-auto scrollbar-none">
          {notificationsContent}
        </div>
      </div>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[78vh]">
        <DrawerHeader>
          <DrawerTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4" />
            Notificações
            {unreadCount > 0 ? (
              <span className="ml-auto rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
                {unreadCount} nova{unreadCount === 1 ? "" : "s"}
              </span>
            ) : null}
          </DrawerTitle>
          <DrawerDescription>Toque para abrir. Arraste para o lado para excluir.</DrawerDescription>
        </DrawerHeader>

        <div className="pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
          {notificationsContent}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
