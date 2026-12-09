import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Bell, CheckCheck, Send, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useActiveGroup } from "@/hooks/useActiveGroup";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

const DEFAULT_PREFS = {
  enabled: true,
  birthdays_enabled: true,
  notes_enabled: true,
  chat_enabled: true,
  group_requests_enabled: true,
  events_enabled: true,
  absences_enabled: true,
};

type NotificationPrefs = typeof DEFAULT_PREFS;

function decodeBase64Url(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

type NotificationRow = {
  id: string;
  title: string;
  message: string;
  type: string;
  created_at: string;
  read_at: string | null;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  group_id?: string | null;
};

interface NotificationSettingsSectionProps {
  compact?: boolean;
}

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

export function NotificationSettingsSection({ compact = false }: NotificationSettingsSectionProps) {
  const { user } = useAuth();
  const { activeGroupId } = useActiveGroup();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read_at).length,
    [notifications],
  );

  const resolveNotificationHref = (item: NotificationRow) => {
    if (item.entity_type === "nota" && item.entity_id) {
      return `/notas/editar/${encodeURIComponent(item.entity_id)}`;
    }

    if (item.entity_type === "evento" && item.entity_id) {
      return `/calendario?eventId=${encodeURIComponent(item.entity_id)}`;
    }

    if (item.entity_type === "birthday" && item.entity_id) {
      return `/notificacoes/abrir?id=${encodeURIComponent(item.id)}`;
    }

    if (item.entity_type?.startsWith("absence_") || item.type.startsWith("absence_")) {
      return `/notificacoes/abrir?id=${encodeURIComponent(item.id)}`;
    }

    return "/configuracoes?section=notifications";
  };

  const loadPreferences = async () => {
    if (!user) return;

    const { data, error } = await supabase
      .from("notification_preferences")
      .select("enabled, birthdays_enabled, notes_enabled, chat_enabled, group_requests_enabled, events_enabled, absences_enabled")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("[NotificationSettingsSection] loadPreferences", error);
      return;
    }

    if (!data) {
      await supabase.from("notification_preferences").upsert({ user_id: user.id, ...DEFAULT_PREFS } as any, {
        onConflict: "user_id",
      });
      setPrefs(DEFAULT_PREFS);
      return;
    }

    setPrefs({
      enabled: data.enabled ?? true,
      birthdays_enabled: data.birthdays_enabled ?? true,
      notes_enabled: data.notes_enabled ?? true,
      chat_enabled: data.chat_enabled ?? true,
      group_requests_enabled: data.group_requests_enabled ?? true,
      events_enabled: data.events_enabled ?? true,
      absences_enabled: data.absences_enabled ?? true,
    });
  };

  const loadNotifications = async () => {
    if (!user) return;
    setLoading(true);
    try {
      let query = supabase
        .from("notifications")
        .select("id, title, message, type, created_at, read_at, entity_type, entity_id, metadata, group_id")
        .eq("user_id", user.id)
        .gte("created_at", new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString())
        .order("created_at", { ascending: false })
        .limit(50);
      if (activeGroupId) query = query.or(`group_id.eq.${activeGroupId},group_id.is.null`);
      const { data, error } = await query;

      if (error) throw error;
      setNotifications(((data as any[]) ?? []) as NotificationRow[]);
    } catch (error) {
      console.error("[NotificationSettingsSection] loadNotifications", error);
      toast.error("Não foi possível carregar notificações.");
    } finally {
      setLoading(false);
    }
  };

  const requestBrowserNotificationPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      toast.error("Este dispositivo ou navegador não oferece suporte a notificações push.");
      return false;
    }

    if (Notification.permission === "granted") return true;

    if (Notification.permission === "denied") {
      toast.error("Notificações bloqueadas. Ative novamente nas permissões do navegador.");
      return false;
    }

    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      toast.success("Permissão de notificação ativada.");
      return true;
    }

    toast.error("Permissão de notificação não concedida.");
    return false;
  };

  const syncPushSubscription = async (enabled: boolean) => {
    if (!user || !pushSupported) return false;
    const registration = await navigator.serviceWorker.ready;
    const current = await registration.pushManager.getSubscription();
    if (!enabled) {
      if (current) {
        await supabase.functions.invoke("send-web-push", { body: { action: "unsubscribe", endpoint: current.endpoint } });
        await current.unsubscribe();
      }
      setPushSubscribed(false);
      return true;
    }

    const { data, error } = await supabase.functions.invoke("send-web-push", { body: { action: "public-key" } });
    if (error || !data?.publicKey) throw new Error("Push indisponível: configure VAPID no Supabase e implante a função send-web-push.");
    const applicationServerKey = decodeBase64Url(data.publicKey);
    let subscription = current;
    if (subscription && subscription.options.applicationServerKey) {
      const currentKey = new Uint8Array(subscription.options.applicationServerKey);
      if (currentKey.length !== applicationServerKey.length || currentKey.some((byte, index) => byte !== applicationServerKey[index])) {
        await subscription.unsubscribe();
        subscription = null;
      }
    }
    if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    const { error: subscribeError } = await supabase.functions.invoke("send-web-push", { body: { action: "subscribe", subscription: subscription.toJSON() } });
    if (subscribeError) throw subscribeError;
    setPushSubscribed(true);
    return true;
  };

  const savePreference = async (next: Partial<NotificationPrefs>) => {
    if (!user) return;

    if (next.enabled === true) {
      const granted = await requestBrowserNotificationPermission();
      if (!granted) {
        setPrefs((prev) => ({ ...prev, enabled: false }));
        return;
      }
      try {
        await syncPushSubscription(true);
      } catch (error) {
        console.error("[NotificationSettingsSection] push subscription", error);
        toast.error(error instanceof Error ? error.message : "Não foi possível ativar notificações neste dispositivo.");
        return;
      }
    } else if (next.enabled === false) {
      await syncPushSubscription(false).catch(() => undefined);
    }

    const merged = { ...prefs, ...next };
    setPrefs(merged);
    setSaving(true);
    try {
      const { error } = await supabase
        .from("notification_preferences")
        .upsert({ user_id: user.id, ...merged } as any, { onConflict: "user_id" });
      if (error) throw error;
    } catch (error) {
      console.error("[NotificationSettingsSection] savePreference", error);
      toast.error("Não foi possível salvar as preferências.");
      setPrefs(prefs);
    } finally {
      setSaving(false);
    }
  };

  const enableThisDevice = async () => {
    if (!prefs.enabled) {
      toast.error("Ative primeiro a opção geral de notificações.");
      return;
    }
    const granted = await requestBrowserNotificationPermission();
    if (!granted) return;
    try {
      await syncPushSubscription(true);
      toast.success("Este dispositivo está pronto para receber notificações push.");
    } catch (error) {
      console.error("[NotificationSettingsSection] enableThisDevice", error);
      toast.error(error instanceof Error ? error.message : "Não foi possível ativar push neste dispositivo.");
    }
  };

  const sendTestPush = async () => {
    try {
      const { data, error } = await supabase.functions.invoke("send-web-push", { body: { action: "send-test" } });
      if (error) throw error;
      if (!data?.devices) {
        toast.error("Nenhum dispositivo está inscrito para receber push.");
        setPushSubscribed(false);
        return;
      }
      if (!data?.sent) throw new Error("O servidor não conseguiu entregar o push de teste.");
      toast.success("Push enviado. Confira a central de notificações do dispositivo.");
    } catch (error) {
      console.error("[NotificationSettingsSection] sendTestPush", error);
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar o push de teste.");
    }
  };

  useEffect(() => {
    // Compatibilidade com navegadores sem suporte a push fica verificada abaixo.
  }, []);

  const markOneAsRead = async (id: string) => {
    const nowIso = new Date().toISOString();
    setNotifications((prev) => prev.map((item) => (item.id === id ? { ...item, read_at: nowIso } : item)));

    const { error } = await supabase.from("notifications").update({ read_at: nowIso } as any).eq("id", id);
    if (error) {
      console.error("[NotificationSettingsSection] markOneAsRead", error);
      toast.error("Não foi possível atualizar esta notificação.");
      void loadNotifications();
    }
  };

  const markAllAsRead = async () => {
    if (!user || unreadCount === 0) return;
    const nowIso = new Date().toISOString();
    setNotifications((prev) => prev.map((item) => ({ ...item, read_at: item.read_at ?? nowIso })));

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: nowIso } as any)
      .eq("user_id", user.id)
      .is("read_at", null);

    if (error) {
      console.error("[NotificationSettingsSection] markAllAsRead", error);
      toast.error("Não foi possível marcar todas como lidas.");
      void loadNotifications();
      return;
    }

    toast.success("Notificações marcadas como lidas.");
  };

  useEffect(() => {
    if (!user) return;
    void Promise.all([loadPreferences(), loadNotifications()]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, activeGroupId]);

  useEffect(() => {
    const supported = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    setPushSupported(supported);
    if (!supported) return;
    void navigator.serviceWorker.ready.then((registration) => registration.pushManager.getSubscription()).then((subscription) => setPushSubscribed(!!subscription)).catch(() => setPushSubscribed(false));
  }, []);

  useEffect(() => {
    if (!user || !activeGroupId) return;
    void supabase.rpc("generate_today_birthday_notifications" as any, {
      _group_id: activeGroupId,
      _recipient_user_id: user.id,
    } as any);
  }, [activeGroupId, user]);

  useEffect(() => {
    if (!user || !activeGroupId) return;
    void supabase.rpc("generate_absence_notifications" as any, { _group_id: activeGroupId, _recipient_user_id: user.id } as any);
  }, [activeGroupId, user]);

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel(`notifications-settings:${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const incoming = payload.new as NotificationRow;
            setNotifications((prev) => [incoming, ...prev.filter((row) => row.id !== incoming.id)].slice(0, 50));
            return;
          }

          if (payload.eventType === "UPDATE") {
            const incoming = payload.new as NotificationRow;
            setNotifications((prev) => prev.map((row) => (row.id === incoming.id ? incoming : row)));
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  return (
    <Card className={compact ? "overflow-hidden rounded-xl border-border/60 shadow-none" : undefined}>
      <CardHeader className={compact ? "pb-3 pt-3 px-3" : undefined}>
        <CardTitle className={compact ? "text-sm flex items-center gap-2" : "flex items-center gap-2"}>
          <Bell className={compact ? "h-4 w-4" : "h-5 w-5"} />
          Notificações
          {unreadCount > 0 && <Badge className="ml-auto">{unreadCount}</Badge>}
        </CardTitle>
        <CardDescription className={compact ? "text-xs" : undefined}>
          Receba avisos no dispositivo e acompanhe as novidades do seu grupo.
        </CardDescription>
      </CardHeader>

      <CardContent className={compact ? "space-y-4 pb-3 px-3" : "space-y-4"}>
        <div className={`${compact ? "rounded-lg" : "rounded-xl"} space-y-3 border border-border/50 bg-muted/10 p-3`}>
          <div className="flex items-center justify-between">
            <Label className={compact ? "text-xs" : "text-sm"}>Ativar notificações</Label>
            <Switch checked={prefs.enabled} disabled={saving} onCheckedChange={(checked) => void savePreference({ enabled: checked })} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <p className="text-xs text-muted-foreground sm:col-span-2">
              {pushSupported ? (pushSubscribed ? "Este dispositivo está inscrito para receber avisos push." : "Ative para receber avisos neste dispositivo, inclusive com o app fechado. O navegador precisa permitir notificações.") : "Este navegador não oferece suporte a push. Você ainda verá notificações dentro do app."}
            </p>
            {pushSupported && prefs.enabled && !pushSubscribed && <div className="sm:col-span-2"><Button type="button" variant="outline" size={compact ? "sm" : "default"} disabled={saving} onClick={() => void enableThisDevice()}><Smartphone className="mr-2 h-4 w-4" />Ativar neste dispositivo</Button></div>}
            {pushSupported && prefs.enabled && pushSubscribed && <div className="sm:col-span-2"><Button type="button" variant="outline" size={compact ? "sm" : "default"} disabled={saving} onClick={() => void sendTestPush()}><Send className="mr-2 h-4 w-4" />Enviar notificação de teste</Button></div>}
            <div className="flex items-center justify-between gap-2">
              <Label className={compact ? "text-xs" : "text-sm"}>Aniversariantes</Label>
              <Switch
                checked={prefs.birthdays_enabled}
                disabled={saving || !prefs.enabled}
                onCheckedChange={(checked) => void savePreference({ birthdays_enabled: checked })}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Label className={compact ? "text-xs" : "text-sm"}>Notas criadas</Label>
              <Switch
                checked={prefs.notes_enabled}
                disabled={saving || !prefs.enabled}
                onCheckedChange={(checked) => void savePreference({ notes_enabled: checked })}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Label className={compact ? "text-xs" : "text-sm"}>Mensagens no chat</Label>
              <Switch checked={prefs.chat_enabled} disabled={saving || !prefs.enabled} onCheckedChange={(checked) => void savePreference({ chat_enabled: checked })} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Label className={compact ? "text-xs" : "text-sm"}>Solicitações de grupo</Label>
              <Switch
                checked={prefs.group_requests_enabled}
                disabled={saving || !prefs.enabled}
                onCheckedChange={(checked) => void savePreference({ group_requests_enabled: checked })}
              />
            </div>
            <div className="flex items-center justify-between gap-2 sm:col-span-2">
              <Label className={compact ? "text-xs" : "text-sm"}>Eventos criados</Label>
              <Switch
                checked={prefs.events_enabled}
                disabled={saving || !prefs.enabled}
                onCheckedChange={(checked) => void savePreference({ events_enabled: checked })}
              />
            </div>
            <div className="flex items-center justify-between gap-2 sm:col-span-2">
              <Label className={compact ? "text-xs" : "text-sm"}>Acompanhamento de presença</Label>
              <Switch checked={prefs.absences_enabled} disabled={saving || !prefs.enabled} onCheckedChange={(checked) => void savePreference({ absences_enabled: checked })} />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className={compact ? "text-xs font-medium" : "text-sm font-medium"}>Central de notificações</p>
            <Button
              type="button"
              variant="outline"
              size={compact ? "sm" : "default"}
              className={compact ? "h-7 text-xs" : undefined}
              disabled={unreadCount === 0}
              onClick={() => void markAllAsRead()}
            >
              <CheckCheck className="mr-1.5 h-3.5 w-3.5" />
              Marcar todas como lidas
            </Button>
          </div>

          {loading ? (
            <p className={compact ? "text-xs text-muted-foreground" : "text-sm text-muted-foreground"}>Carregando notificações...</p>
          ) : notifications.length === 0 ? (
            <p className={compact ? "text-xs text-muted-foreground" : "text-sm text-muted-foreground"}>Você ainda não possui notificações.</p>
          ) : (
            <div className="space-y-2">
              {notifications.map((item) => {
                const createdLabel = formatCreatedAt(item.created_at);
                const displayTitle = recomputeBirthdayTitle(item);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (!item.read_at) void markOneAsRead(item.id);
                      navigate(resolveNotificationHref(item));
                    }}
                    style={{ borderRadius: compact ? "10px" : "12px" }}
                    className={`${compact ? "rounded-lg" : "rounded-xl"} w-full border border-border/50 bg-muted/10 p-3 text-left transition-colors hover:bg-accent/40`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className={compact ? "text-xs font-semibold" : "text-sm font-semibold"}>{displayTitle}</p>
                      {!item.read_at && <Badge variant="secondary">Nova</Badge>}
                    </div>
                    <p className={compact ? "text-xs text-muted-foreground" : "text-sm text-muted-foreground"}>{item.message}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{createdLabel}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
