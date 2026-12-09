import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Moon, Sun, Monitor, Trash2, UserPlus, Shield, User, Download, FileSpreadsheet, Upload, Edit3, MoreHorizontal, Eye, EyeOff, Camera, Bell, Info, Crown, RotateCcw, ChevronRight, Smartphone, CircleHelp, Lightbulb } from "lucide-react";
import { useTheme } from "next-themes";
import { useAuth } from "@/hooks/useAuth";
import { useActiveGroup } from "@/hooks/useActiveGroup";
import { z } from "zod";
import type { CellValue } from "exceljs";
import { toast } from "sonner";
import { applyThemePreset, ThemePresetId, CustomThemeConfig, THEME_PRESETS_META } from "@/lib/theme-presets";
import { useIsMobile } from "@/hooks/use-mobile";
import { GroupSettingsSection } from "@/components/settings/GroupSettingsSection";
import { NotificationSettingsSection } from "@/components/settings/NotificationSettingsSection";
import { AppSettingsSection } from "@/components/settings/AppSettingsSection";
import { HelpCenterSection } from "@/components/settings/HelpCenterSection";
import { FeedbackSection } from "@/components/settings/FeedbackSection";

const userEmailSchema = z.object({
  email: z.string()
    .trim()
    .min(1, "Email é obrigatório")
    .email("Email inválido")
    .max(255, "Email deve ter no máximo 255 caracteres"),
});

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { ImageCropDialog } from "@/components/ImageCropDialog";
import { cn } from "@/lib/utils";

const SuperAdminUsuarios = lazy(() => import("@/pages/SuperAdminUsuarios"));
const ConfiguracoesGrupoAdmin = lazy(() => import("@/pages/ConfiguracoesGrupoAdmin"));

const ENABLE_LEGACY_USER_MANAGEMENT = false;

type DesktopSettingsSection = "users" | "theme" | "group" | "notifications" | "data" | "superAdmin" | "about" | "app" | "help" | "feedback";

interface UserWithRole {
  id: string;
  email: string | null;
  username: string | null;
  role: 'admin' | 'user';
  created_at: string;
}

function deriveNameFromEmail(email?: string | null) {
  if (!email) return "";
  const localPart = email.split("@")[0] ?? "";
  return localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

const Configuracoes = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, setTheme } = useTheme();
  const { user } = useAuth();
  const { activeGroup, activeGroupId, isAdmin: isGroupAdmin, role: groupRole } = useActiveGroup();
  const isMobile = useIsMobile();
  const [loading, setLoading] = useState(false);
  
  // User management states
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState<'admin' | 'user'>('user');
  const [userToDelete, setUserToDelete] = useState<string | null>(null);

  // Presence: último horário visto por usuário nesta sessão
  const [userLastSeen, setUserLastSeen] = useState<Record<string, string>>({});

  // Online users (presence)
  const [onlineUsers, setOnlineUsers] = useState<{
    user_id: string;
    username: string;
    email: string | null;
    online_at: string;
    last_active_at: string;
  }[]>([]);

  // Dados da conta atual
  const [accountUsername, setAccountUsername] = useState("");
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [accountAvatarUrl, setAccountAvatarUrl] = useState<string | null>(null);
  const [accountNewPassword, setAccountNewPassword] = useState("");
  const [accountConfirmPassword, setAccountConfirmPassword] = useState("");
  const [accountLoading, setAccountLoading] = useState(false);
  const [avatarDialogOpen, setAvatarDialogOpen] = useState(false);
  const [avatarImageSrc, setAvatarImageSrc] = useState<string | null>(null);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Tema e personalização visual (por usuário)
  const [themePreset, setThemePreset] = useState<ThemePresetId>("verde");
  const [customTheme, setCustomTheme] = useState<CustomThemeConfig | null>(null);
  const [savingTheme, setSavingTheme] = useState(false);
  const [userThemes, setUserThemes] = useState<{ id: string; name: string; config: CustomThemeConfig }[]>([]);
  const [themesLoading, setThemesLoading] = useState(false);
  const [newThemeName, setNewThemeName] = useState("");
  const [makeDefaultTheme, setMakeDefaultTheme] = useState(true);
  

  // Navegação interna mobile para subpáginas de configurações
  const [mobileSection, setMobileSection] = useState<"root" | "theme" | "users" | "notifications" | "data" | "about" | "app" | "help" | "feedback">("root");
  const [desktopSection, setDesktopSection] = useState<DesktopSettingsSection | null>(null);
  
  // Importação de membros
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    total: number;
    imported: number;
    skipped: number;
  } | null>(null);
  
  // Backup de dados
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupImporting, setBackupImporting] = useState(false);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [pendingBackupFile, setPendingBackupFile] = useState<File | null>(null);
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);

  useEffect(() => {
    checkAdminStatus();
    if (user) {
      loadAccountInfo();
    }
  }, [user]);

  const canManageRestricted = isAdmin || isGroupAdmin;
  const isSuperAdmin = user?.app_metadata?.super_admin === true;

  useEffect(() => {
    if (!isMobile) return;
    const section = new URLSearchParams(location.search).get("section");
    if (["theme", "users", "notifications", "data", "about", "app", "help", "feedback"].includes(section ?? "")) {
      setMobileSection(section as "theme" | "users" | "notifications" | "data" | "about" | "app" | "help" | "feedback");
    } else {
      setMobileSection("root");
    }
  }, [isMobile, location.search]);

  useEffect(() => {
    if (!user) return;
    if (!canManageRestricted) return;
    void loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, canManageRestricted]);

  const checkAdminStatus = async () => {
    if (!user) return;
    
    try {
      const { data, error } = await supabase
        .rpc('has_role', { _user_id: user.id, _role: 'admin' });
      
      if (error) throw error;
      setIsAdmin(data || false);
    } catch (error) {
      console.error("Erro ao verificar status de admin:", error);
    }
  };

  const loadUsers = async () => {
    if (!user) return;
    
    try {
      const { data, error } = await supabase.functions.invoke('manage-user-access', {
        body: { action: 'list' }
      });

      if (error) {
        console.error("Erro ao carregar usuários (edge function):", error);
        // Tratar explicitamente erro 401 da função para não quebrar a tela
        if ((error as any).message?.includes('Invalid JWT')) {
          toast.error('Não foi possível carregar a lista de usuários agora (sessão inválida). Tente recarregar a página.');
          return;
        }
        throw error;
      }

      if (data?.users) {
        setUsers(data.users as UserWithRole[]);
      } else {
        setUsers([]);
      }
    } catch (error) {
      console.error("Erro ao carregar usuários:", error);
      toast.error("Erro ao carregar lista de usuários");
    }
  };

  const loadUserPreferences = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('user_preferences')
        .select('theme_preset, custom_theme')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setThemePreset("verde");
        setCustomTheme(null);
        applyThemePreset("verde");
      }
    } catch (error) {
      console.error('Erro ao carregar preferências de usuário:', error);
    }
  };

  const loadAccountInfo = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('username, email, avatar_url')
        .eq('id', user.id)
        .maybeSingle();
 
      if (error) {
        console.error('Erro ao carregar perfil do usuário:', error);
      }
 
      const metadataName =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.user_metadata?.username ||
        "";
      const emailName = deriveNameFromEmail(data?.email ?? user.email ?? "");
      setAccountUsername(data?.username || metadataName || emailName);
      setAccountEmail(data?.email ?? user.email ?? null);
      setAccountAvatarUrl(
        (data as any)?.avatar_url ??
        user.user_metadata?.avatar_url ??
        user.user_metadata?.picture ??
        null,
      );
    } catch (error) {
      console.error('Erro inesperado ao carregar perfil do usuário:', error);
    }
  };

  const subscribeToOnlineUsers = () => {
    if (!user) return undefined;

    const channel = supabase.channel(`online-users:${user.id}:${crypto.randomUUID()}`);

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState() as Record<string, any[]>;
        const list: {
          user_id: string;
          username: string;
          email: string | null;
          online_at: string;
          last_active_at: string;
        }[] = [];

        Object.keys(state).forEach((key) => {
          const presences = state[key];
          if (!Array.isArray(presences) || presences.length === 0) return;
          const latest = presences[presences.length - 1] as any;
          if (!latest.user_id) return;
          list.push({
            user_id: latest.user_id,
            username: latest.username || 'Usuário',
            email: latest.email ?? null,
            online_at: latest.online_at || latest.last_active_at || new Date().toISOString(),
            last_active_at: latest.last_active_at || latest.online_at || new Date().toISOString(),
          });
        });

        list.sort((a, b) => (a.last_active_at < b.last_active_at ? 1 : -1));
        setOnlineUsers(list);
        setUserLastSeen((prev) => {
          const next = { ...prev };
          list.forEach((item) => {
            const current = next[item.user_id];
            const candidate = item.last_active_at || item.online_at;
            if (!current || candidate > current) {
              next[item.user_id] = candidate;
            }
          });
          return next;
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const handleAvatarFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') {
        setAvatarImageSrc(result);
        setAvatarDialogOpen(true);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAvatarCropped = async (blob: Blob) => {
    if (!user) return;

    setAvatarSaving(true);
    try {
      const filePath = `${user.id}/avatar.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('member-photos')
        .upload(filePath, blob, {
          cacheControl: '3600',
          upsert: true,
          contentType: 'image/jpeg',
        });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('member-photos').getPublicUrl(filePath);
      const publicUrl = data.publicUrl;

      const { error: profileError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id);

      if (profileError) throw profileError;

      setAccountAvatarUrl(publicUrl);
      toast.success('Foto de perfil atualizada com sucesso');
    } catch (error) {
      console.error('Erro ao atualizar foto de perfil:', error);
      toast.error('Erro ao atualizar foto de perfil');
    } finally {
      setAvatarSaving(false);
      setAvatarDialogOpen(false);
      setAvatarImageSrc(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleUpdateAccount = async () => {
    if (!user) return;
 
    const username = accountUsername.trim();
    if (!username) {
      toast.error('Nome de exibição é obrigatório');
      return;
    }
 
    if (accountNewPassword || accountConfirmPassword) {
      if (accountNewPassword.length < 8) {
        toast.error('A nova senha deve ter pelo menos 8 caracteres');
        return;
      }
      if (accountNewPassword !== accountConfirmPassword) {
        toast.error('As senhas não coincidem');
        return;
      }
    }
 
    setAccountLoading(true);
    try {
      const { error: profileError } = await supabase
        .from('profiles')
        .update({ username })
        .eq('id', user.id);
 
      if (profileError) throw profileError;
 
      let passwordMessage: string | null = null;
 
      if (accountNewPassword) {
        const { error: authError } = await supabase.auth.updateUser({
          password: accountNewPassword,
        });
 
        if (authError) {
          const code = (authError as any).code;
          const message = (authError as any).message as string | undefined;
 
          if (code === 'same_password' || message?.includes('New password should be different')) {
            passwordMessage = 'Nome atualizado, mas a nova senha deve ser diferente da atual.';
          } else {
            throw authError;
          }
        }
      }
 
      if (accountNewPassword) {
        setAccountNewPassword('');
        setAccountConfirmPassword('');
      }
 
      toast.success(passwordMessage || 'Conta atualizada com sucesso');
    } catch (error) {
      console.error('Erro ao atualizar conta:', error);
      toast.error('Erro ao atualizar conta');
    } finally {
      setAccountLoading(false);
    }
  };

  const handleChangeUserRole = async (userId: string, newRole: 'admin' | 'user') => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('manage-user-access', {
        body: { action: 'change_role', user_id: userId, role: newRole },
      });

      if (error) {
        console.error('Erro ao atualizar papel do usuário (edge function):', error);
        if ((error as any).message?.includes('Invalid JWT')) {
          toast.error('Sessão inválida ao atualizar papel do usuário. Recarregue a página e tente novamente.');
          return;
        }
        throw error;
      }

      if (data?.error) {
        toast.error(data.error);
      } else {
        toast.success('Papel do usuário atualizado com sucesso');
        loadUsers();
      }
    } catch (error) {
      console.error('Erro ao atualizar papel do usuário:', error);
      toast.error('Erro ao atualizar papel do usuário');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;

    // Prevent admin from deleting themselves
    if (userToDelete === user?.id) {
      toast.error("Você não pode remover seu próprio acesso");
      setUserToDelete(null);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('manage-user-access', {
        body: { action: 'revoke', user_id: userToDelete },
      });

      if (error) {
        console.error('Erro ao revogar acesso (edge function):', error);
        if ((error as any).message?.includes('Invalid JWT')) {
          toast.error('Sessão inválida ao revogar acesso. Recarregue a página e tente novamente.');
          return;
        }
        throw error;
      }

      if ((data as any)?.error) {
        toast.error((data as any).error);
        return;
      }

      toast.success("Acesso revogado com sucesso!");
      setUserToDelete(null);
      loadUsers();
    } catch (error) {
      console.error("Erro ao remover acesso:", error);
      toast.error("Erro ao revogar acesso");
    } finally {
      setLoading(false);
    }
  };


  const parseDateDDMMYYYY = (value: string | number | undefined | null): string | null => {
    if (value === undefined || value === null || value === "") return null;

    // Quando o Excel envia a data como número (serial)
    if (typeof value === "number" && !Number.isNaN(value)) {
      // Excel serial date: 1 = 1900-01-01
      const excelEpoch = new Date(Date.UTC(1899, 11, 30));
      const jsDate = new Date(excelEpoch.getTime() + value * 24 * 60 * 60 * 1000);
      const year = jsDate.getUTCFullYear();
      const month = String(jsDate.getUTCMonth() + 1).padStart(2, "0");
      const day = String(jsDate.getUTCDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }

    const trimmed = value.toString().trim();
    if (!trimmed) return null;
    const match = trimmed.match(/^([0-9]{2})\/([0-9]{2})\/([0-9]{4})$/);
    if (!match) return null;
    const [, day, month, year] = match;
    return `${year}-${month}-${day}`;
  };

  const normalizeBirthday = (value: string | undefined | null): string | null => {
    if (!value) return null;
    const trimmed = value.toString().trim();
    if (!trimmed) return null;

    // Se vier como DD/MM/AAAA, converte para DD-MM
    const fullDate = parseDateDDMMYYYY(trimmed);
    if (fullDate) {
      const [, month, day] = fullDate.split("-");
      return `${day}-${month}`;
    }

    // Se já estiver como DD-MM, aceita
    if (/^[0-9]{2}-[0-9]{2}$/.test(trimmed)) {
      return trimmed;
    }

    return null;
  };

  const splitCargos = (value: string | undefined | null): string[] => {
    if (!value) return [];
    return value
      .toString()
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean)
      .slice(0, 10);
  };

  const handleDownloadTemplate = async () => {
    const { default: ExcelJS } = await import("exceljs");
    const header = [
      "nome",
      "faixa_etaria",
      "data_nascimento (DD/MM/AAAA)",
      "data_aniversario (DD/MM/AAAA ou DD-MM)",
      "telefone",
      "status_telefone",
      "cargos (separados por vírgula)",
      "observacoes",
    ];

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Membros");
    worksheet.addRow(header);

    const buffer = await workbook.xlsx.writeBuffer();
    const url = URL.createObjectURL(
      new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo_importacao_membros.xlsx";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportMembers = async (file: File) => {
    if (!activeGroupId) {
      toast.error("Selecione um grupo antes de importar membros.");
      return;
    }

    setImporting(true);
    setImportSummary(null);

    try {
      const { default: ExcelJS } = await import("exceljs");
      if (file.size > 5 * 1024 * 1024) {
        throw new Error("A planilha deve ter no máximo 5 MB.");
      }

      const data = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(data);
      const worksheet = workbook.worksheets[0];
      if (!worksheet) throw new Error("A planilha não contém abas.");

      const headers = worksheet.getRow(1).values as CellValue[];
      const rows: Record<string, string>[] = [];
      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1 || rows.length >= 5000) return;
        const parsed: Record<string, string> = {};
        for (let column = 1; column < headers.length; column++) {
          const key = worksheet.getRow(1).getCell(column).text.trim();
          if (key) parsed[key] = row.getCell(column).text;
        }
        rows.push(parsed);
      });

      let imported = 0;
      let skipped = 0;

      for (const row of rows) {
        const nomeRaw = row["nome"] ?? row["Nome"];
        const faixaRaw = row["faixa_etaria"] ?? row["Faixa Etaria"] ?? row["Faixa Etária"];

        const nome = typeof nomeRaw === "string" ? nomeRaw.trim() : "";
        const faixa_etaria = typeof faixaRaw === "string" ? faixaRaw.trim() : "";

        // Campos obrigatórios
        if (!nome || !faixa_etaria) {
          skipped++;
          continue;
        }

        // Apenas faixas permitidas
        const faixasValidas = ["Crianças", "Meninos", "Meninas", "Moços", "Moças"];
        if (!faixasValidas.includes(faixa_etaria)) {
          skipped++;
          continue;
        }

        const dataNascimentoRaw = row["data_nascimento"] ?? row["Data Nascimento"] ?? row["data_nascimento (DD/MM/AAAA)"];
        const dataAniversarioRaw = row["data_aniversario"] ?? row["Data Aniversario"] ?? row["data_aniversario (DD/MM/AAAA ou DD-MM)"];
        const telefoneRaw = row["telefone"] ?? row["Telefone"];
        const statusTelefoneRaw = row["status_telefone"] ?? row["Status Telefone"];
        const cargosRaw = row["cargos"] ?? row["Cargos"] ?? row["cargos (separados por vírgula)"];
        const observacoesRaw = row["observacoes"] ?? row["Observacoes"] ?? row["Observações"];

        const data_nascimento = parseDateDDMMYYYY(dataNascimentoRaw);
        const data_aniversario = normalizeBirthday(
          dataAniversarioRaw ? String(dataAniversarioRaw).trim() : null
        );

        const telefone = telefoneRaw ? String(telefoneRaw).trim() : null;
        const status_telefone = statusTelefoneRaw ? String(statusTelefoneRaw).trim() : null;
        const observacoes = observacoesRaw ? String(observacoesRaw).trim() : null;
        const cargosArray = splitCargos(String(cargosRaw || ""));

        try {
          const { error } = await supabase.from("membros").insert([
            {
              nome,
              group_id: activeGroupId,
              faixa_etaria,
              data_nascimento,
              data_aniversario,
              telefone,
              status_telefone,
              observacoes,
              cargos: cargosArray.length ? cargosArray : null,
            },
          ]);

          if (error) {
            console.error("Erro ao inserir membro da importação:", error, row);
            skipped++;
          } else {
            imported++;
          }
        } catch (err) {
          console.error("Erro inesperado ao importar linha:", err, row);
          skipped++;
        }
      }

      setImportSummary({
        total: rows.length,
        imported,
        skipped,
      });

      if (imported > 0) {
        toast.success(`Importação concluída: ${imported} membros importados, ${skipped} pulados.`);
      } else {
        toast.error("Nenhum membro foi importado. Verifique o arquivo.");
      }
    } catch (error) {
      console.error("Erro ao importar membros:", error);
      toast.error("Erro ao ler o arquivo de importação");
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadBackup = async () => {
    setBackupLoading(true);
    setBackupStatus(null);
    try {
      const { data, error } = await supabase.functions.invoke('backup-admin', {
        body: { action: 'export' },
      });

      if (error) {
        console.error('Erro ao gerar backup (edge function):', error);
        if ((error as any).message?.includes('Invalid JWT')) {
          toast.error('Sessão inválida ao gerar backup. Recarregue a página e tente novamente.');
          return;
        }
        throw error;
      }

      const backup = (data as any)?.backup;
      if (!backup) {
        throw new Error('Resposta inválida ao gerar backup');
      }

      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `backup_app_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success("Backup gerado com sucesso.");
      setBackupStatus("Backup gerado com sucesso.");
    } catch (error) {
      console.error("Erro ao gerar backup:", error);
      toast.error("Erro ao gerar backup de dados");
      setBackupStatus("Erro ao gerar backup. Verifique o console para detalhes.");
    } finally {
      setBackupLoading(false);
    }
  };

  const handleImportBackup = async (file: File) => {
    setBackupImporting(true);
    setBackupStatus(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);

      if (!parsed || typeof parsed !== "object" || !parsed.data) {
        throw new Error("Arquivo de backup inválido");
      }

      const { data, error } = await supabase.functions.invoke('backup-admin', {
        body: { action: 'import', backup: parsed },
      });

      if (error) {
        console.error('Erro ao importar backup (edge function):', error);
        if ((error as any).message?.includes('Invalid JWT')) {
          toast.error('Sessão inválida ao importar backup. Recarregue a página e tente novamente.');
          return;
        }
        throw error;
      }

      if ((data as any)?.error) {
        const errMsg = (data as any).error;
        const code = (data as any).code;
        const message = (data as any).message;
        
        let displayMessage = errMsg;
        
        if (code === '23505') {
          displayMessage = `Conflito de dados: ${message || 'Duplicidade de registro'} (código 23505)`;
        } else if (code === '23503') {
          displayMessage = `Referência inválida: ${message || 'Registro dependente não encontrado'} (código 23503)`;
        } else if (message) {
          displayMessage = `${errMsg}: ${message}`;
        }
        
        toast.error(displayMessage);
        setBackupStatus(`Falha ao importar: ${displayMessage}`);
        return;
      }

      const imported = (data as any)?.imported;
      let successMsg = "Backup importado com sucesso.";
      if (imported) {
        const total = Object.values(imported).reduce((sum: number, v: any) => sum + (v || 0), 0);
        successMsg = `Backup importado: ${total} registros restaurados.`;
      }
      
      toast.success(successMsg);
      setBackupStatus(successMsg);
    } catch (error) {
      console.error("Erro ao importar backup:", error);
      toast.error("Erro ao importar backup de dados");
      setBackupStatus("Erro ao importar backup. Verifique o arquivo e tente novamente.");
    } finally {
      setBackupImporting(false);
    }
  };
  const handleAddUser = async () => {
    // Validate email
    const validation = userEmailSchema.safeParse({ email: newUserEmail.trim() });
    
    if (!validation.success) {
      const firstError = validation.error.errors[0];
      toast.error(firstError.message);
      return;
    }

    setLoading(true);
    try {
      // Chamar edge function para adicionar usuário
      const { data, error } = await supabase.functions.invoke('manage-user-access', {
        body: { email: newUserEmail.trim(), role: newUserRole }
      });

      if (error) {
        console.error('Erro ao adicionar usuário (edge function):', error);
        if ((error as any).message?.includes('Invalid JWT')) {
          toast.error('Sessão inválida ao adicionar usuário. Recarregue a página e tente novamente.');
          return;
        }
        throw error;
      }

      if (data.error) {
        toast.error(data.error);
        return;
      }

      toast.success("Acesso concedido com sucesso!");
      setNewUserEmail("");
      setNewUserRole('user');
      loadUsers();
    } catch (error) {
      console.error("Erro ao adicionar usuário:", error);
      toast.error("Erro ao conceder acesso");
    } finally {
      setLoading(false);
    }
  };


  const applyPresetInstant = (preset: ThemePresetId) => {
    setThemePreset(preset);
    applyThemePreset(preset);
  };

  const handleSaveTheme = async () => {
    toast.info("A identidade visual do Zelo agora é única.");
  };

  const handleResetTheme = async () => {
    setThemePreset("verde");
    setTheme("system");
    applyThemePreset("verde");
    toast.success("Modo de exibição restaurado.");
  };

  if (isMobile) {
    return (
      <div className="settings-mobile min-h-screen bg-background overflow-x-hidden">
        <div
          className={cn(
            "mx-auto max-w-md space-y-3 overflow-x-hidden px-3 pt-3",
            mobileSection === "root"
              ? "h-[calc(100dvh-4.5rem)] overflow-hidden pb-3"
              : "pb-28 scrollbar-none",
          )}
        >
          {mobileSection === "root" && (
            <div className="grid h-full grid-rows-[repeat(10,minmax(0,1fr))] gap-2.5">
              <Card
                className="hover-scale cursor-pointer"
                onClick={() => navigate("/configuracoes?section=users")}
              >
                <CardHeader className="flex h-full flex-row items-center gap-3 px-4 py-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground">
                    <User className="h-4 w-4" />
                  </div>
                  <div className="flex-1 text-left">
                    <CardTitle className="text-sm">Minha conta</CardTitle>
                    <CardDescription className="line-clamp-2 text-xs">
                      Foto, nome, e-mail e senha da sua conta.
                    </CardDescription>
                  </div>
                  <ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground" />
                </CardHeader>
              </Card>

              <Card
                className="hover-scale cursor-pointer"
                onClick={() => navigate("/configuracoes?section=theme")}
              >
                <CardHeader className="flex h-full flex-row items-center gap-3 px-4 py-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground">
                    <Monitor className="h-4 w-4" />
                  </div>
                  <div className="flex-1 text-left">
                    <CardTitle className="text-sm">Aparência</CardTitle>
                    <CardDescription className="line-clamp-2 text-xs">
                      Cores, modo claro/escuro e aparência geral do app.
                    </CardDescription>
                  </div>
                  <ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground" />
                </CardHeader>
              </Card>

              <Card
                className="hover-scale cursor-pointer"
                onClick={() => navigate("/configuracoes?section=notifications")}
              >
                <CardHeader className="flex h-full flex-row items-center gap-3 px-4 py-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="flex-1 text-left">
                    <CardTitle className="text-sm">Notificações</CardTitle>
                    <CardDescription className="line-clamp-2 text-xs">
                      Alertas de aniversários, eventos, notas e solicitações.
                    </CardDescription>
                  </div>
                  <ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground" />
                </CardHeader>
              </Card>

              {isGroupAdmin && activeGroup && (
                <Card
                  className="hover-scale cursor-pointer"
                  onClick={() => navigate("/grupo/info")}
                >
                  <CardHeader className="flex h-full flex-row items-center gap-3 px-4 py-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground">
                      <Shield className="h-4 w-4" />
                    </div>
                    <div className="flex-1 text-left">
                      <CardTitle className="text-sm">Visualizar grupo</CardTitle>
                      <CardDescription className="line-clamp-2 text-xs">
                        Membros, administradores e informações do grupo.
                      </CardDescription>
                    </div>
                    <ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground" />
                  </CardHeader>
                </Card>
              )}

              {canManageRestricted && (
                <Card
                  className="hover-scale cursor-pointer"
                  onClick={() => navigate("/configuracoes?section=data")}
                >
                  <CardHeader className="flex h-full flex-row items-center gap-3 px-4 py-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground">
                      <FileSpreadsheet className="h-4 w-4" />
                    </div>
                    <div className="flex-1 text-left">
                      <CardTitle className="text-sm">Importação e backup</CardTitle>
                      <CardDescription className="line-clamp-2 text-xs">
                        Importar planilhas e gerenciar backups de dados.
                      </CardDescription>
                    </div>
                    <ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground" />
                  </CardHeader>
                </Card>
              )}

              {isSuperAdmin && (
                <Card
                  className="hover-scale cursor-pointer border-primary/40 bg-primary/5"
                  onClick={() => navigate("/configuracoes/super-admin")}
                >
                  <CardHeader className="flex h-full flex-row items-center gap-3 px-4 py-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <Crown className="h-4 w-4" />
                    </div>
                    <div className="flex-1 text-left">
                      <CardTitle className="text-sm">Super administração</CardTitle>
                      <CardDescription className="line-clamp-2 text-xs">
                        Controle seguro de usuários e vínculos do app.
                      </CardDescription>
                    </div>
                    <ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground" />
                  </CardHeader>
                </Card>
              )}

              <Card
                className="hover-scale cursor-pointer"
                onClick={() => navigate("/configuracoes?section=about")}
              >
                <CardHeader className="flex h-full flex-row items-center gap-3 px-4 py-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground">
                    <Info className="h-4 w-4" />
                  </div>
                  <div className="flex-1 text-left">
                    <CardTitle className="text-sm">Sobre nós</CardTitle>
                    <CardDescription className="line-clamp-2 text-xs">
                      Objetivo do Zelo e como o app ajuda a mocidade.
                    </CardDescription>
                  </div>
                  <ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground" />
                </CardHeader>
              </Card>
              {([ ["app", "Aplicativo", "Versão e instalação neste dispositivo", Smartphone], ["help", "Ajuda e tutoriais", "Pesquise respostas e veja o guia passo a passo", CircleHelp], ["feedback", "Enviar feedback", "Compartilhe uma ideia ou relate um erro", Lightbulb] ] as const).map(([section, title, description, Icon]) => (
                <Card key={section} className="hover-scale cursor-pointer" onClick={() => navigate(`/configuracoes?section=${section}`)}>
                  <CardHeader className="flex h-full flex-row items-center gap-3 px-4 py-2.5"><div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground"><Icon className="h-4 w-4" /></div><div className="flex-1 text-left"><CardTitle className="text-sm">{title}</CardTitle><CardDescription className="line-clamp-2 text-xs">{description}</CardDescription></div><ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground" /></CardHeader>
                </Card>
              ))}
            </div>
          )}

          {mobileSection === "theme" && (
            <div className="space-y-4">
              {/* 1️⃣ Aparência do app */}
              <Card>
                <CardHeader className="pb-3 pt-3 px-3">
                  <CardTitle className="text-sm">Aparência do app</CardTitle>
                  <CardDescription className="text-xs">
                    Escolha entre modo claro, escuro ou seguir o sistema.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pb-3 px-3 space-y-3">
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold">Modo de exibição</Label>
                    <p className="text-[11px] text-muted-foreground">
                      Veja uma prévia da interface antes de escolher.
                    </p>
                    <div className="grid gap-3">
                      {[
                        {
                          id: "light",
                          title: "Claro",
                          description: "Superfícies claras e contraste suave.",
                          icon: Sun,
                          previewClass: "bg-[#f4f1e8]",
                          panelClass: "bg-white border-[#d6d1c5]",
                          mutedClass: "bg-[#e5e1d7]",
                          accentClass: "bg-[#d8cfae]",
                        },
                        {
                          id: "dark",
                          title: "Escuro",
                          description: "Menos brilho para ambientes escuros.",
                          icon: Moon,
                          previewClass: "bg-[#171916]",
                          panelClass: "bg-[#292b27] border-[#464842]",
                          mutedClass: "bg-[#3a3c37]",
                          accentClass: "bg-[#d8cfae]",
                        },
                        {
                          id: "system",
                          title: "Sistema",
                          description: "Acompanha automaticamente seu dispositivo.",
                          icon: Monitor,
                          previewClass: "bg-[linear-gradient(110deg,#f4f1e8_0%,#f4f1e8_49%,#171916_50%,#171916_100%)]",
                          panelClass: "bg-[linear-gradient(110deg,#fff_0%,#fff_49%,#292b27_50%,#292b27_100%)] border-[#77776f]",
                          mutedClass: "bg-[linear-gradient(90deg,#e5e1d7_0%,#e5e1d7_49%,#3a3c37_50%,#3a3c37_100%)]",
                          accentClass: "bg-[#d8cfae]",
                        },
                      ].map((mode) => {
                        const Icon = mode.icon;
                        const active = theme === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setTheme(mode.id)}
                            aria-pressed={active}
                            style={{ borderRadius: "12px" }}
                            className={`overflow-hidden rounded-xl border text-left outline-none transition-all focus-visible:ring-2 focus-visible:ring-primary/70 ${
                              active
                                ? "border-primary bg-primary/5 ring-1 ring-inset ring-primary/45"
                                : "border-border/60 bg-background/50"
                            }`}
                          >
                            <span className={`block h-32 border-b border-border/45 p-3 ${mode.previewClass}`}>
                              <span className={`block h-full overflow-hidden rounded-xl border p-2 shadow-sm ${mode.panelClass}`}>
                                <span className="mb-2 flex items-center gap-1.5">
                                  <span className={`h-2.5 w-2.5 rounded-full ${mode.accentClass}`} />
                                  <span className={`h-2.5 flex-1 rounded-full ${mode.mutedClass}`} />
                                </span>
                                <span className="grid h-[4.75rem] grid-cols-[1.1fr_0.75fr] gap-2">
                                  <span className={`rounded-lg p-2 ${mode.mutedClass}`}>
                                    <span className={`block h-2 w-3/4 rounded-full ${mode.accentClass}`} />
                                    <span className="mt-2 flex h-9 items-end gap-1">
                                      {[45, 72, 58, 88].map((height, index) => (
                                        <span
                                          key={index}
                                          className={`flex-1 rounded-t-sm ${mode.accentClass}`}
                                          style={{ height: `${height}%`, opacity: 0.55 + index * 0.12 }}
                                        />
                                      ))}
                                    </span>
                                  </span>
                                  <span className="space-y-1.5">
                                    <span className={`block h-5 rounded-md ${mode.mutedClass}`} />
                                    <span className={`block h-5 rounded-md ${mode.mutedClass}`} />
                                    <span className={`block h-5 rounded-md ${mode.accentClass}`} />
                                  </span>
                                </span>
                              </span>
                            </span>
                            <span className="flex items-start gap-2.5 p-3">
                              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-semibold text-foreground">{mode.title}</span>
                                  {active ? <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">Atual</span> : null}
                                </span>
                                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{mode.description}</span>
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* 2️⃣ Paleta de cores do app */}
              <Card className="hidden">
                <CardHeader className="pb-3 pt-3 px-3">
                  <CardTitle className="text-sm">Paleta de cores do app</CardTitle>
                  <CardDescription className="text-xs">
                    Selecione a combinação de cores preferida para o app.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pb-3 px-3 space-y-3">
                  <p className="text-[11px] text-muted-foreground">
                    A personalização de cores ainda não está disponível no celular.
                  </p>

                  <div className="space-y-2">
                    <Label className="text-xs">Paletas disponíveis</Label>
                    <div className="flex flex-col gap-1.5">
                      {THEME_PRESETS_META.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setThemePreset(preset.id);
                            applyPresetInstant(preset.id);
                          }}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                            themePreset === preset.id
                              ? "border-primary bg-primary/5"
                              : "border-border bg-card"
                          }`}
                        >
                          <div className="flex flex-col gap-0.5">
                            <span className="text-xs font-medium">{preset.label}</span>
                            <span className="text-[11px] text-muted-foreground">
                              {preset.description}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {preset.preview.primary && (
                              <span
                                className="h-4 w-4 rounded-full border border-border"
                                style={{
                                  backgroundColor: `hsl(${preset.preview.primary})`,
                                }}
                              />
                            )}
                            {preset.preview.accent && (
                              <span
                                className="h-4 w-4 rounded-full border border-border"
                                style={{
                                  backgroundColor: `hsl(${preset.preview.accent})`,
                                }}
                              />
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <Button
                    type="button"
                    onClick={handleSaveTheme}
                    disabled={savingTheme}
                    className="mt-2 gap-1.5 h-8 text-xs w-full"
                  >
                    {savingTheme ? "Salvando..." : "Salvar tema"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResetTheme}
                    disabled={savingTheme}
                    className="gap-1.5 h-8 text-xs w-full"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restaurar tema padrão
                  </Button>
                </CardContent>
              </Card>

            </div>
          )}

          {mobileSection === "users" && (
            <div className="space-y-4">
              {/* Mesmos cards da aba "Usuários" no desktop */}
              <Card>
                <CardHeader className="pb-3 pt-3 px-3">
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <User className="h-4 w-4" />
                    Minha conta
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Atualize sua foto, nome de exibição e senha de acesso.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pb-3 px-3">
                  <div className="rounded-2xl border border-border/50 bg-muted/10 p-3">
                    <div className="flex items-center gap-3">
                    <Avatar className="h-16 w-16 rounded-2xl">
                      {accountAvatarUrl ? (
                        <AvatarImage src={accountAvatarUrl} alt="Foto de perfil" className="rounded-2xl object-cover" />
                      ) : (
                        <AvatarFallback className="rounded-2xl text-lg">
                          {(accountUsername || "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      )}
                    </Avatar>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-sm font-semibold">{accountUsername || "Minha conta"}</p>
                      <p className="truncate text-xs text-muted-foreground">{accountEmail}</p>
                      {groupRole ? <p className="truncate text-xs text-muted-foreground">Papel no grupo: {groupRole === "admin" ? "Administrador" : "Membro"}</p> : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-1 gap-1.5 h-8 text-xs"
                        disabled={avatarSaving}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Camera className="h-3.5 w-3.5" />
                        {avatarSaving ? "Salvando..." : "Alterar foto"}
                      </Button>
                    </div>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarFileChange}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs">Email</Label>
                    <Input value={accountEmail ?? ""} disabled className="text-xs" />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs">Nome de exibição</Label>
                    <Input
                      value={accountUsername}
                      onChange={(e) => setAccountUsername(e.target.value)}
                      placeholder="Seu nome"
                      disabled={accountLoading}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <div className="space-y-2">
                      <Label className="text-xs">Nova senha</Label>
                      <div className="relative">
                        <Input
                          type={showNewPassword ? "text" : "password"}
                          value={accountNewPassword}
                          onChange={(e) => setAccountNewPassword(e.target.value)}
                          placeholder="Deixe em branco para manter"
                          disabled={accountLoading}
                          className="pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((prev) => !prev)}
                          className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
                          aria-label={showNewPassword ? "Ocultar senha" : "Mostrar senha"}
                        >
                          {showNewPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs">Confirmar nova senha</Label>
                      <div className="relative">
                        <Input
                          type={showConfirmPassword ? "text" : "password"}
                          value={accountConfirmPassword}
                          onChange={(e) => setAccountConfirmPassword(e.target.value)}
                          placeholder="Repita a nova senha"
                          disabled={accountLoading}
                          className="pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
                          aria-label={showConfirmPassword ? "Ocultar senha" : "Mostrar senha"}
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      onClick={handleUpdateAccount}
                      disabled={accountLoading}
                      className="gap-1.5 h-8 text-xs"
                    >
                      {accountLoading ? "Salvando..." : "Salvar alterações"}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {ENABLE_LEGACY_USER_MANAGEMENT && canManageRestricted && (
                <>
                  <Card>
                    <CardHeader className="pb-3 pt-3 px-3">
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <Shield className="h-4 w-4" />
                    Gerenciar Usuários
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Controle quem tem acesso
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pb-3 px-3">
                  <div className="flex gap-2 flex-wrap">
                    <div className="flex-1 min-w-0">
                      <Input
                        placeholder="Email do usuário"
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        type="email"
                        disabled={loading}
                      />
                    </div>
                    <Select
                      value={newUserRole}
                      onValueChange={(value: "admin" | "user") => setNewUserRole(value)}
                      disabled={loading}
                    >
                      <SelectTrigger className="w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="user">Usuário</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      onClick={handleAddUser}
                      disabled={loading || !newUserEmail}
                      className="gap-1.5 h-8 px-3 text-xs"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    {users.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-3">
                        Nenhum usuário ainda
                      </p>
                    ) : (
                      users.map((userItem) => {
                        const presence = onlineUsers.find((o) => o.user_id === userItem.id);
                        const isOnline = !!presence;
                        const lastSeen = isOnline
                          ? presence.last_active_at
                          : userLastSeen[userItem.id] ?? null;

                        return (
                          <div
                            key={userItem.id}
                            className="flex items-center justify-between p-2 border rounded-lg"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <User className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                              <div className="min-w-0 flex-1">
                                <p className="font-medium text-xs truncate">
                                  {userItem.username || "(sem username)"}
                                </p>
                                <p className="text-[10px] text-muted-foreground truncate">
                                  {userItem.email ?? "Email não disponível"}
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                  {isOnline
                                    ? "Online agora"
                                    : lastSeen
                                      ? `Offline • Última vez online em ${new Date(lastSeen).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}`
                                      : "Offline • Nenhum registro nesta sessão"}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <Select
                                value={userItem.role}
                                onValueChange={(value: "admin" | "user") =>
                                  handleChangeUserRole(userItem.id, value)
                                }
                                disabled={loading}
                              >
                                <SelectTrigger className="w-[92px] h-7 text-[10px]">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="user">User</SelectItem>
                                  <SelectItem value="admin">Admin</SelectItem>
                                </SelectContent>
                              </Select>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setUserToDelete(userItem.id)}
                                disabled={loading || userItem.id === user?.id}
                                className="h-7 w-7 p-0"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </CardContent>
              </Card>
                </>
              )}
            </div>
          )}

          {mobileSection === "notifications" && (
            <div className="space-y-4">
              <NotificationSettingsSection compact />
            </div>
          )}
          {mobileSection === "app" && <AppSettingsSection />}
          {mobileSection === "help" && <HelpCenterSection />}
          {mobileSection === "feedback" && <FeedbackSection />}

          {mobileSection === "about" && (
            <div className="space-y-4">
              <Card className="hidden">
                <CardHeader className="pb-3 pt-3 px-3">
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <Info className="h-4 w-4" />
                    Sobre nós
                  </CardTitle>
                  <CardDescription className="text-xs">
                    O Zelo foi criado para organizar o cuidado com a mocidade de forma simples, segura e colaborativa.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pb-3 px-3">
                  <div className="rounded-2xl border border-border/50 bg-muted/10 p-3">
                    <p className="text-sm font-semibold">Nosso objetivo</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Reunir membros, reuniões, visitas, notas, cargos e estatísticas em um só lugar para ajudar o grupo gestor a acompanhar melhor cada jovem.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-border/50 bg-muted/10 p-3">
                    <p className="text-sm font-semibold">Como o app ajuda</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      O app reduz retrabalho, protege informações por grupo gestor e facilita decisões com dados claros, histórico organizado e notificações úteis.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-border/50 bg-muted/10 p-3">
                    <p className="text-sm font-semibold">Compromisso</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      A prioridade é manter uma experiência discreta, rápida e segura para que a tecnologia sirva ao cuidado, não atrapalhe a rotina.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {mobileSection === "data" && canManageRestricted && (
            <div className="space-y-4">
              <Card>
                <CardHeader className="pb-3 pt-3 px-3">
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <FileSpreadsheet className="h-4 w-4" />
                    Importar membros
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Importe vários membros de uma vez usando uma planilha modelo (.xlsx)
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pb-3 px-3">
                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="gap-1.5 h-8 text-xs"
                      onClick={handleDownloadTemplate}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar modelo (.xlsx)
                    </Button>
                    <p className="text-[11px] text-muted-foreground">
                      Campos obrigatórios: <strong>nome</strong> e <strong>faixa_etaria</strong>. Datas no
                      formato <strong>DD/MM/AAAA</strong>.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <Label className="text-xs">Arquivo para importação</Label>
                    <input
                      type="file"
                      accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        void handleImportMembers(file);
                        e.target.value = "";
                      }}
                      disabled={importing}
                      className="w-full rounded-2xl border border-border/50 bg-muted/10 px-3 py-2 text-xs text-muted-foreground file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-foreground"
                    />
                  </div>

                  {importSummary && (
                    <div className="text-[11px] text-muted-foreground border rounded-md p-2">
                      <p>Total de linhas na planilha: {importSummary.total}</p>
                      <p>Importados com sucesso: {importSummary.imported}</p>
                      <p>Pulados por erro ou dados faltando: {importSummary.skipped}</p>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3 pt-3 px-3">
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <Download className="h-4 w-4" />
                    Backup de dados
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Gere um arquivo JSON com membros, reuniões, presenças, notas e lembretes, ou importe um
                    backup existente.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pb-3 px-3">
                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      onClick={handleDownloadBackup}
                      disabled={backupLoading}
                      className="gap-1.5 h-8 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {backupLoading ? "Gerando backup..." : "Gerar/atualizar backup (JSON)"}
                    </Button>
                    <p className="text-[11px] text-muted-foreground">
                      Recomendo gerar um novo backup antes de qualquer importação.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <Label className="text-xs">Importar backup (JSON)</Label>
                    <input
                      type="file"
                      accept="application/json"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setPendingBackupFile(file);
                        setConfirmImportOpen(true);
                        e.target.value = "";
                      }}
                      disabled={backupImporting}
                      className="w-full rounded-2xl border border-border/50 bg-muted/10 px-3 py-2 text-xs text-muted-foreground file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-foreground"
                    />
                  </div>

                  {backupStatus && (
                    <p className="text-[11px] text-muted-foreground border rounded-md p-2">
                      {backupStatus}
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    );
  }

  const desktopSettingsItems: {
    value: DesktopSettingsSection;
    title: string;
    description: string;
    icon: typeof Monitor;
  }[] = [
    {
      value: "users",
      title: "Usuário",
      description: "Foto, nome de usuário, email e senha da sua conta.",
      icon: User,
    },
    {
      value: "theme",
      title: "Aparência",
      description: "Modo claro, escuro e preferências visuais do app.",
      icon: Monitor,
    },
    {
      value: "group",
      title: "Grupo gestor",
      description: "Nome, senha, membros e solicitações de entrada.",
      icon: Shield,
    },
    {
      value: "notifications",
      title: "Notificações",
      description: "Escolha quais alertas e lembretes deseja receber.",
      icon: Bell,
    },
    { value: "app", title: "Aplicativo", description: "Versão, instalação e atualizações do Zelo.", icon: Smartphone },
    { value: "help", title: "Ajuda e tutoriais", description: "Pesquise como usar os recursos do aplicativo.", icon: CircleHelp },
    { value: "feedback", title: "Enviar feedback", description: "Envie ideias, bugs e erros para a equipe.", icon: Lightbulb },
    ...(canManageRestricted
      ? [
          {
            value: "data" as const,
            title: "Importação e backup",
            description: "Importe membros e proteja os dados do grupo.",
            icon: FileSpreadsheet,
          },
        ]
      : []),
    ...(isSuperAdmin
      ? [
          {
            value: "superAdmin" as const,
            title: "Super administração",
            description: "Gerencie usuários e permissões globais do Zelo.",
            icon: Crown,
          },
        ]
      : []),
    {
      value: "about",
      title: "Sobre o Zelo",
      description: "Objetivo, funcionamento e compromisso do aplicativo.",
      icon: Info,
    },
  ];

  const selectedDesktopSetting = desktopSettingsItems.find((item) => item.value === desktopSection) ?? null;
  const SelectedDesktopIcon = selectedDesktopSetting?.icon ?? Monitor;
  const desktopTabValue =
    desktopSection === "theme"
      ? "tema"
      : desktopSection === "users"
        ? "usuarios"
      : desktopSection === "data"
          ? "dados"
          : desktopSection ?? "";

  return (
    <div className="h-full w-full overflow-hidden bg-background">
      <Tabs value={desktopTabValue} className="h-full w-full">
        <div className={`grid h-full min-h-0 gap-3 p-3 ${
          selectedDesktopSetting
            ? "grid-cols-[minmax(20rem,0.86fr)_minmax(36rem,1.7fr)]"
            : "grid-cols-1"
        }`}>
          <Card className="flex min-h-0 flex-col overflow-hidden rounded-[20px] border-border/60 bg-card/90 shadow-none">
            <CardHeader className="px-4 pb-3 pt-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg font-semibold">Configurações</CardTitle>
                  <CardDescription className="mt-0.5 text-sm">
                    Personalize o app e gerencie seu grupo.
                  </CardDescription>
                </div>
                <span className="flex h-9 min-w-9 items-center justify-center rounded-full bg-secondary px-3 text-sm font-semibold tabular-nums text-foreground">
                  {desktopSettingsItems.length}
                </span>
              </div>
            </CardHeader>
            <CardContent className="min-h-0 flex-1 px-4 pb-4 pt-1">
              <div className="h-full min-h-0 space-y-2.5 overflow-y-auto p-1 scrollbar-none">
                {desktopSettingsItems.map((item) => {
                  const Icon = item.icon;
                  const active = desktopSection === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setDesktopSection((current) => current === item.value ? null : item.value)}
                      className={`group flex min-h-[5.35rem] w-full items-center gap-4 rounded-2xl border p-3 text-left outline-none transition-all hover:border-primary/50 hover:bg-secondary/45 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/70 ${
                        active
                          ? "border-primary bg-primary/10 ring-1 ring-inset ring-primary/55"
                          : "border-border/55 bg-background/50"
                      }`}
                    >
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-semibold text-foreground">{item.title}</span>
                        <span className="mt-1 block truncate text-sm text-muted-foreground">{item.description}</span>
                      </span>
                      <ChevronRight className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${active ? "rotate-180 text-primary" : "group-hover:translate-x-0.5"}`} />
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {selectedDesktopSetting ? (
            <Card className="flex min-h-0 flex-col overflow-hidden rounded-[20px] border-border/60 bg-card/90 shadow-none">
              <CardHeader className="flex-none border-b border-border/45 px-4 pb-3 pt-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary">
                    <SelectedDesktopIcon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <CardTitle className="truncate text-xl font-semibold">{selectedDesktopSetting.title}</CardTitle>
                    <CardDescription className="mt-0.5 truncate text-sm">{selectedDesktopSetting.description}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4 scrollbar-none">
                <TabsContent value="group" className="mt-0 space-y-3">
                  <GroupSettingsSection />
                  {isGroupAdmin && activeGroup ? (
                    <Suspense
                      fallback={
                        <div className="rounded-2xl border border-border/60 p-6 text-sm text-muted-foreground">
                          Carregando administração avançada...
                        </div>
                      }
                    >
                      <ConfiguracoesGrupoAdmin embedded advancedOnly />
                    </Suspense>
                  ) : null}
                </TabsContent>

                <TabsContent value="notifications" className="mt-0">
                  <NotificationSettingsSection />
                </TabsContent>
                <TabsContent value="app" className="mt-0"><AppSettingsSection /></TabsContent>
                <TabsContent value="help" className="mt-0"><HelpCenterSection /></TabsContent>
                <TabsContent value="feedback" className="mt-0"><FeedbackSection /></TabsContent>

                <TabsContent value="about" className="mt-0">
                  <Card className="rounded-2xl border-border/60 shadow-none">
                    <CardHeader className="px-4 pb-3 pt-4">
                      <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                        <Info className="h-5 w-5" />
                        Sobre o Zelo
                      </CardTitle>
                      <CardDescription>
                        Tecnologia a serviço do cuidado com a mocidade.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3 px-4 pb-4 pt-0 lg:grid-cols-3">
                      {[
                        ["Nosso objetivo", "Reunir membros, reuniões, visitas, notas, cargos e estatísticas em um só lugar para apoiar o grupo gestor."],
                        ["Como o app ajuda", "O Zelo reduz retrabalho, organiza históricos e facilita decisões com informações claras e protegidas por grupo."],
                        ["Nosso compromisso", "Manter uma experiência discreta, rápida e segura para que a tecnologia ajude sem atrapalhar a rotina."],
                      ].map(([title, description]) => (
                        <div key={title} className="rounded-2xl border border-border/55 bg-background/50 p-4">
                          <h3 className="font-semibold text-foreground">{title}</h3>
                          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="superAdmin" className="mt-0">
                  <Suspense
                    fallback={
                      <div className="rounded-2xl border border-border/60 p-6 text-sm text-muted-foreground">
                        Carregando super administração...
                      </div>
                    }
                  >
                    <SuperAdminUsuarios embedded />
                  </Suspense>
                </TabsContent>

            <TabsContent value="tema" className="mt-0 space-y-4 md:space-y-6">
              {/* Appearance & Theme Presets */}
              <Card>
                <CardHeader className="pb-3 md:pb-6 pt-3 md:pt-6 px-3 md:px-6">
                  <CardTitle className="text-sm md:text-lg">Aparência</CardTitle>
                  <CardDescription className="text-xs md:text-sm">
                    Escolha como o app acompanha o modo claro ou escuro
                  </CardDescription>
                </CardHeader>
                <CardContent className="pb-3 md:pb-6 px-3 md:px-6 space-y-4">
                  <div className="space-y-3 md:space-y-4">
                    <div>
                      <Label className="text-sm font-semibold">Modo de exibição</Label>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Escolha um modo e veja uma prévia da interface antes de aplicar.
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        {
                          id: "light",
                          title: "Claro",
                          description: "Superfícies claras e contraste suave.",
                          icon: Sun,
                          previewClass: "bg-[#f4f1e8]",
                          panelClass: "bg-white border-[#d6d1c5]",
                          mutedClass: "bg-[#e5e1d7]",
                          accentClass: "bg-[#d8cfae]",
                        },
                        {
                          id: "dark",
                          title: "Escuro",
                          description: "Menos brilho para ambientes escuros.",
                          icon: Moon,
                          previewClass: "bg-[#171916]",
                          panelClass: "bg-[#292b27] border-[#464842]",
                          mutedClass: "bg-[#3a3c37]",
                          accentClass: "bg-[#d8cfae]",
                        },
                        {
                          id: "system",
                          title: "Sistema",
                          description: "Acompanha automaticamente seu dispositivo.",
                          icon: Monitor,
                          previewClass: "bg-[linear-gradient(110deg,#f4f1e8_0%,#f4f1e8_49%,#171916_50%,#171916_100%)]",
                          panelClass: "bg-[linear-gradient(110deg,#fff_0%,#fff_49%,#292b27_50%,#292b27_100%)] border-[#77776f]",
                          mutedClass: "bg-[linear-gradient(90deg,#e5e1d7_0%,#e5e1d7_49%,#3a3c37_50%,#3a3c37_100%)]",
                          accentClass: "bg-[#d8cfae]",
                        },
                      ].map((mode) => {
                        const Icon = mode.icon;
                        const active = theme === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setTheme(mode.id)}
                            aria-pressed={active}
                            className={`overflow-hidden rounded-2xl border text-left outline-none transition-all hover:border-primary/55 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-primary/70 ${
                              active ? "border-primary bg-primary/5 ring-1 ring-primary/55" : "border-border/60 bg-background/45"
                            }`}
                          >
                            <span className={`block h-32 border-b border-border/45 p-3 ${mode.previewClass}`}>
                              <span className={`block h-full overflow-hidden rounded-xl border p-2 shadow-sm ${mode.panelClass}`}>
                                <span className="mb-2 flex items-center gap-1.5">
                                  <span className={`h-2.5 w-2.5 rounded-full ${mode.accentClass}`} />
                                  <span className={`h-2.5 flex-1 rounded-full ${mode.mutedClass}`} />
                                </span>
                                <span className="grid h-[4.75rem] grid-cols-[1.1fr_0.75fr] gap-2">
                                  <span className={`rounded-lg p-2 ${mode.mutedClass}`}>
                                    <span className={`block h-2 w-3/4 rounded-full ${mode.accentClass}`} />
                                    <span className="mt-2 flex h-9 items-end gap-1">
                                      {[45, 72, 58, 88].map((height, index) => (
                                        <span key={index} className={`flex-1 rounded-t-sm ${mode.accentClass}`} style={{ height: `${height}%`, opacity: 0.55 + index * 0.12 }} />
                                      ))}
                                    </span>
                                  </span>
                                  <span className="space-y-1.5">
                                    <span className={`block h-5 rounded-md ${mode.mutedClass}`} />
                                    <span className={`block h-5 rounded-md ${mode.mutedClass}`} />
                                    <span className={`block h-5 rounded-md ${mode.accentClass}`} />
                                  </span>
                                </span>
                              </span>
                            </span>
                            <span className="flex items-start gap-2.5 p-3">
                              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-semibold text-foreground">{mode.title}</span>
                                  {active ? <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">Atual</span> : null}
                                </span>
                                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{mode.description}</span>
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="hidden space-y-3 md:space-y-4">
                    <Label className="text-xs md:text-sm">Paleta base</Label>
                    <p className="text-[11px] md:text-xs text-muted-foreground mb-1">
                      Escolha o tom principal do app. O resultado é aplicado em tempo real em
                      botões, destaques e navegação lateral.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
                      {/* Azul (padrão) */}
                      <button
                        type="button"
                        onClick={() => {
                          setThemePreset("azul");
                          applyPresetInstant("azul");
                        }}
                        className={`group relative flex flex-col items-start rounded-xl border bg-card p-3 md:p-4 text-left shadow-[var(--shadow-2xs)] transition hover:shadow-[var(--shadow-sm)] hover:-translate-y-[1px] hover:ring-2 hover:ring-primary/60 ${
                          themePreset === "azul" ? "border-primary" : "border-border"
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold md:text-sm">Azul (padrão)</span>
                            <p className="text-[11px] md:text-xs text-muted-foreground mt-0.5">
                              Visual confiável para painéis de dados e uso diário.
                            </p>
                          </div>
                          {themePreset === "azul" && (
                            <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-primary bg-primary/5 border-primary/40">
                              Atual
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex gap-1.5 md:gap-2">
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(207 64% 47%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(207 64% 57%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(215 16% 94%)" }} />
                        </div>
                      </button>

                      {/* Laranja */}
                      <button
                        type="button"
                        onClick={() => {
                          setThemePreset("laranja");
                          applyPresetInstant("laranja");
                        }}
                        className={`group relative flex flex-col items-start rounded-xl border bg-card p-3 md:p-4 text-left shadow-[var(--shadow-2xs)] transition hover:shadow-[var(--shadow-sm)] hover:-translate-y-[1px] hover:ring-2 hover:ring-primary/60 ${
                          themePreset === "laranja" ? "border-primary" : "border-border"
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold md:text-sm">Laranja</span>
                            <p className="text-[11px] md:text-xs text-muted-foreground mt-0.5">
                              Destaques quentes para chamadas e ações importantes.
                            </p>
                          </div>
                          {themePreset === "laranja" && (
                            <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-primary bg-primary/5 border-primary/40">
                              Atual
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex gap-1.5 md:gap-2">
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(33 100% 45%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(33 100% 55%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(27 22% 95%)" }} />
                        </div>
                      </button>

                      {/* Verde */}
                      <button
                        type="button"
                        onClick={() => {
                          setThemePreset("verde");
                          applyPresetInstant("verde");
                        }}
                        className={`group relative flex flex-col items-start rounded-xl border bg-card p-3 md:p-4 text-left shadow-[var(--shadow-2xs)] transition hover:shadow-[var(--shadow-sm)] hover:-translate-y-[1px] hover:ring-2 hover:ring-primary/60 ${
                          themePreset === "verde" ? "border-primary" : "border-border"
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold md:text-sm">Verde</span>
                            <p className="text-[11px] md:text-xs text-muted-foreground mt-0.5">
                              Sensação de estabilidade e foco em acompanhamento.
                            </p>
                          </div>
                          {themePreset === "verde" && (
                            <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-primary bg-primary/5 border-primary/40">
                              Atual
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex gap-1.5 md:gap-2">
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(138 62% 38%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(138 62% 46%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(120 18% 93%)" }} />
                        </div>
                      </button>

                      {/* Rosa */}
                      <button
                        type="button"
                        onClick={() => {
                          setThemePreset("rosa");
                          applyPresetInstant("rosa");
                        }}
                        className={`group relative flex flex-col items-start rounded-xl border bg-card p-3 md:p-4 text-left shadow-[var(--shadow-2xs)] transition hover:shadow-[var(--shadow-sm)] hover:-translate-y-[1px] hover:ring-2 hover:ring-primary/60 ${
                          themePreset === "rosa" ? "border-primary" : "border-border"
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold md:text-sm">Rosa</span>
                            <p className="text-[11px] md:text-xs text-muted-foreground mt-0.5">
                              Destaque marcante para interfaces mais expressivas.
                            </p>
                          </div>
                          {themePreset === "rosa" && (
                            <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-primary bg-primary/5 border-primary/40">
                              Atual
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex gap-1.5 md:gap-2">
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(335 100% 42%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(335 100% 50%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(300 20% 94%)" }} />
                        </div>
                      </button>

                      {/* Roxo */}
                      <button
                        type="button"
                        onClick={() => {
                          setThemePreset("roxo");
                          applyPresetInstant("roxo");
                        }}
                        className={`group relative flex flex-col items-start rounded-xl border bg-card p-3 md:p-4 text-left shadow-[var(--shadow-2xs)] transition hover:shadow-[var(--shadow-sm)] hover:-translate-y-[1px] hover:ring-2 hover:ring-primary/60 ${
                          themePreset === "roxo" ? "border-primary" : "border-border"
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold md:text-sm">Roxo</span>
                            <p className="text-[11px] md:text-xs text-muted-foreground mt-0.5">
                              Aparência moderna com toques de roxo profundo.
                            </p>
                          </div>
                          {themePreset === "roxo" && (
                            <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-primary bg-primary/5 border-primary/40">
                              Atual
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex gap-1.5 md:gap-2">
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(292 100% 32%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(292 100% 40%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(280 22% 92%)" }} />
                        </div>
                      </button>

                      {/* Vermelho */}
                      <button
                        type="button"
                        onClick={() => {
                          setThemePreset("vermelho");
                          applyPresetInstant("vermelho");
                        }}
                        className={`group relative flex flex-col items-start rounded-xl border bg-card p-3 md:p-4 text-left shadow-[var(--shadow-2xs)] transition hover:shadow-[var(--shadow-sm)] hover:-translate-y-[1px] hover:ring-2 hover:ring-primary/60 ${
                          themePreset === "vermelho" ? "border-primary" : "border-border"
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold md:text-sm">Vermelho</span>
                            <p className="text-[11px] md:text-xs text-muted-foreground mt-0.5">
                              Ênfase forte para alertas e estados críticos.
                            </p>
                          </div>
                          {themePreset === "vermelho" && (
                            <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-primary bg-primary/5 border-primary/40">
                              Atual
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex gap-1.5 md:gap-2">
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(0 74% 53%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(0 74% 60%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(0 10% 93%)" }} />
                        </div>
                      </button>

                      {/* Amarelo */}
                      <button
                        type="button"
                        onClick={() => {
                          setThemePreset("amarelo");
                          applyPresetInstant("amarelo");
                        }}
                        className={`group relative flex flex-col items-start rounded-xl border bg-card p-3 md:p-4 text-left shadow-[var(--shadow-2xs)] transition hover:shadow-[var(--shadow-sm)] hover:-translate-y-[1px] hover:ring-2 hover:ring-primary/60 ${
                          themePreset === "amarelo" ? "border-primary" : "border-border"
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold md:text-sm">Amarelo</span>
                            <p className="text-[11px] md:text-xs text-muted-foreground mt-0.5">
                              Tema luminoso, ótimo para ambientes mais claros.
                            </p>
                          </div>
                          {themePreset === "amarelo" && (
                            <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-primary bg-primary/5 border-primary/40">
                              Atual
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex gap-1.5 md:gap-2">
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(51 100% 50%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(51 100% 56%)" }} />
                          <span className="h-5 w-8 rounded" style={{ backgroundColor: "hsl(48 96% 93%)" }} />
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Controles guiados de intensidade e contraste */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                    {/* controles de intensidade removidos */}

                    {/* controles de contraste removidos */}
                  </div>

                  {/* Pré-visualização em tempo real */}
                  <div className="hidden mt-2 md:mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                    <div className="space-y-2">
                      <Label className="text-xs md:text-sm">Prévia de cartão e botões</Label>
                      <div className="rounded-xl border bg-card p-3 md:p-4 space-y-2 shadow-sm">
                        <p className="text-xs md:text-sm font-medium">Reunião desta semana</p>
                        <p className="text-[11px] md:text-xs text-muted-foreground">
                          Veja rapidamente os principais indicadores da sua classe.
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button size="sm" className="h-7 md:h-8 text-[11px] md:text-xs">
                            Ver detalhes
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 md:h-8 text-[11px] md:text-xs"
                          >
                            Registrar presença
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-xs md:text-sm">Prévia de gráficos e dock/sidebar</Label>
                      <div className="rounded-xl border bg-card p-3 md:p-4 space-y-3 shadow-sm">
                        <div className="flex gap-1.5 items-end h-14">
                          {["--chart-1", "--chart-2", "--chart-3", "--chart-4"].map((token, idx) => (
                            <div
                              key={token}
                              className="flex-1 rounded-t-md"
                              style={{
                                backgroundColor: `hsl(var(${token}))`,
                                height: `${40 + idx * 6}px`,
                              }}
                            />
                          ))}
                          <div
                            className="w-1 rounded-t-md"
                            style={{
                              backgroundColor: "hsl(var(--chart-muted))",
                              height: "32px",
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between rounded-full bg-muted px-3 py-1.5">
                          <div className="flex gap-2">
                            {["--primary", "--accent", "--chart-1", "--chart-2"].map((token) => (
                              <span
                                key={token}
                                className="h-6 w-6 rounded-full"
                                style={{ backgroundColor: `hsl(var(${token}))` }}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] md:text-xs text-muted-foreground">
                            Prévia da dock / sidebar
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Ações de tema e dock */}
                  <div className="flex flex-col md:flex-row gap-2 md:items-center justify-between">
                    <div className="hidden flex-col gap-2 sm:flex-row">
                      <Button
                        type="button"
                        onClick={handleSaveTheme}
                        disabled={savingTheme}
                        className="gap-1.5 md:gap-2 h-8 md:h-10 text-xs md:text-sm"
                      >
                        {savingTheme ? "Salvando..." : "Salvar tema"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleResetTheme}
                        disabled={savingTheme}
                        className="gap-1.5 md:gap-2 h-8 md:h-10 text-xs md:text-sm"
                      >
                        <RotateCcw className="h-3.5 w-3.5 md:h-4 md:w-4" />
                        Restaurar tema padrão
                      </Button>
                    </div>

                    <div className="hidden flex-col sm:flex-row gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="gap-1.5 md:gap-2 h-8 md:h-10 text-xs md:text-sm"
                        onClick={() => navigate("/?edit=1")}
                      >
                        <Edit3 className="h-3.5 w-3.5 md:h-4 md:w-4" />
                        Modo edição da tela inicial
                      </Button>

                    </div>
                  </div>
                </CardContent>
               </Card>

               {/* Minha conta - disponível para todos os usuários */}
               <Card className="hidden">
                 <CardHeader className="pb-3 md:pb-6 pt-3 md:pt-6 px-3 md:px-6">
                   <CardTitle className="flex items-center gap-1.5 md:gap-2 text-sm md:text-lg">
                     <User className="h-4 w-4 md:h-5 md:w-5" />
                     Minha conta
                   </CardTitle>
                   <CardDescription className="text-xs md:text-sm">
                     Atualize seu username, senha de acesso e foto de perfil.
                   </CardDescription>
                 </CardHeader>
                 <CardContent className="space-y-3 md:space-y-4 pb-3 md:pb-6 px-3 md:px-6">
                   <div className="flex items-center gap-4">
                     <Avatar className="h-14 w-14 md:h-16 md:w-16">
                       {accountAvatarUrl ? (
                         <AvatarImage src={accountAvatarUrl} alt="Foto de perfil" />
                       ) : (
                         <AvatarFallback>
                           {(accountUsername || 'U').charAt(0).toUpperCase()}
                         </AvatarFallback>
                       )}
                     </Avatar>
                     <div className="space-y-1">
                       <Button
                         type="button"
                         variant="outline"
                         size="sm"
                         className="gap-1.5 md:gap-2 h-8 md:h-9 text-xs md:text-sm"
                         disabled={avatarSaving}
                         onClick={() => fileInputRef.current?.click()}
                       >
                         <Camera className="h-3.5 w-3.5 md:h-4 md:w-4" />
                         {avatarSaving ? 'Salvando foto...' : 'Alterar foto de perfil'}
                       </Button>
                        <p className="text-[11px] md:text-xs text-muted-foreground">
                          Ajuste a imagem como na foto de perfil da sua conta.
                        </p>
                     </div>
                     <input
                       ref={fileInputRef}
                       type="file"
                       accept="image/*"
                       className="hidden"
                       onChange={handleAvatarFileChange}
                     />
                   </div>

                   <div className="space-y-2">
                     <Label className="text-xs md:text-sm">Email</Label>
                     <Input value={accountEmail ?? ''} disabled className="text-xs md:text-sm" />
                   </div>

                   <div className="space-y-2">
                     <Label className="text-xs md:text-sm">Username</Label>
                     <Input
                       value={accountUsername}
                       onChange={(e) => setAccountUsername(e.target.value)}
                       placeholder="Seu username"
                       disabled={accountLoading}
                     />
                   </div>

                   <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                     <div className="space-y-2">
                       <Label className="text-xs md:text-sm">Nova senha</Label>
                       <div className="relative">
                         <Input
                           type={showNewPassword ? 'text' : 'password'}
                           value={accountNewPassword}
                           onChange={(e) => setAccountNewPassword(e.target.value)}
                           placeholder="Deixe em branco para manter"
                           disabled={accountLoading}
                           className="pr-10"
                         />
                         <button
                           type="button"
                           onClick={() => setShowNewPassword((prev) => !prev)}
                           className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
                           aria-label={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}
                         >
                           {showNewPassword ? (
                             <EyeOff className="h-4 w-4" />
                           ) : (
                             <Eye className="h-4 w-4" />
                           )}
                         </button>
                       </div>
                     </div>
                     <div className="space-y-2">
                       <Label className="text-xs md:text-sm">Confirmar nova senha</Label>
                       <div className="relative">
                         <Input
                           type={showConfirmPassword ? 'text' : 'password'}
                           value={accountConfirmPassword}
                           onChange={(e) => setAccountConfirmPassword(e.target.value)}
                           placeholder="Repita a nova senha"
                           disabled={accountLoading}
                           className="pr-10"
                         />
                         <button
                           type="button"
                           onClick={() => setShowConfirmPassword((prev) => !prev)}
                           className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
                           aria-label={showConfirmPassword ? 'Ocultar senha' : 'Mostrar senha'}
                         >
                           {showConfirmPassword ? (
                             <EyeOff className="h-4 w-4" />
                           ) : (
                             <Eye className="h-4 w-4" />
                           )}
                         </button>
                       </div>
                     </div>
                   </div>

                   <div className="space-y-3">
                     <div className="flex justify-end">
                       <Button
                         type="button"
                         onClick={handleUpdateAccount}
                         disabled={accountLoading}
                         className="gap-1.5 md:gap-2 h-8 md:h-10 text-xs md:text-sm"
                       >
                         {accountLoading ? 'Salvando...' : 'Salvar alterações'}
                       </Button>
                     </div>
                   </div>
                 </CardContent>
               </Card>

               {avatarImageSrc && (
                 <ImageCropDialog
                   open={avatarDialogOpen}
                   onOpenChange={setAvatarDialogOpen}
                   imageSrc={avatarImageSrc}
                   onCropComplete={handleAvatarCropped}
                 />
               )}
             </TabsContent>

            {(canManageRestricted || desktopSection === "users") && (
              <>
                <TabsContent value="usuarios" className="space-y-4 md:space-y-6">
                  {/* Account Management for current user */}
                  <Card className="rounded-2xl border-border/60 bg-card/80 shadow-none">
                    <CardHeader className="border-b border-border/45 px-4 pb-4 pt-4">
                      <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                        <User className="h-5 w-5" />
                        Minha conta
                      </CardTitle>
                      <CardDescription className="text-sm">
                        Gerencie sua identidade e as credenciais usadas para acessar o Zelo.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5 px-4 pb-4 pt-4">
                       <div className="flex items-center gap-4 rounded-xl border border-border/55 bg-secondary/35 p-4">
                         <Avatar className="h-20 w-20 shrink-0 rounded-xl border border-border/60">
                           {accountAvatarUrl ? (
                             <AvatarImage src={accountAvatarUrl} alt="Foto de perfil" className="rounded-xl object-cover" />
                           ) : (
                             <AvatarFallback className="rounded-xl text-xl font-semibold">
                               {(accountUsername || 'U').charAt(0).toUpperCase()}
                             </AvatarFallback>
                           )}
                         </Avatar>
                         <div className="min-w-0 flex-1 space-y-2">
                           <div>
                             <p className="truncate text-base font-semibold text-foreground">
                               {accountUsername || "Minha conta"}
                             </p>
                             <p className="truncate text-sm text-muted-foreground">
                               {accountEmail || "Email não informado"}
                             </p>
                             {groupRole ? (
                               <p className="truncate text-sm text-muted-foreground">
                                 Papel no grupo: {groupRole === "admin" ? "Administrador" : "Membro"}
                               </p>
                             ) : null}
                           </div>
                           <Button
                             type="button"
                             variant="outline"
                             size="sm"
                             className="h-9 gap-2 rounded-lg text-sm"
                             disabled={avatarSaving}
                             onClick={() => fileInputRef.current?.click()}
                           >
                             <Camera className="h-4 w-4" />
                             {avatarSaving ? 'Salvando foto...' : 'Alterar foto'}
                           </Button>
                         </div>
                         <input
                           ref={fileInputRef}
                           type="file"
                           accept="image/*"
                           className="hidden"
                           onChange={handleAvatarFileChange}
                         />
                       </div>
 
                       <div className="grid gap-3 lg:grid-cols-2">
                         <div className="space-y-2 rounded-xl border border-border/55 bg-background/45 p-3">
                           <Label className="text-sm font-medium">Email</Label>
                           <Input value={accountEmail ?? ''} disabled className="h-10 rounded-lg text-sm" />
                           <p className="text-xs text-muted-foreground">O email de acesso não pode ser alterado aqui.</p>
                         </div>
 
                         <div className="space-y-2 rounded-xl border border-border/55 bg-background/45 p-3">
                           <Label className="text-sm font-medium">Nome de exibição</Label>
                           <Input
                             value={accountUsername}
                             onChange={(e) => setAccountUsername(e.target.value)}
                             placeholder="Seu nome"
                             disabled={accountLoading}
                             className="h-10 rounded-lg"
                           />
                           <p className="text-xs text-muted-foreground">Este nome aparece para os outros membros.</p>
                         </div>
                       </div>
 
                       <div className="grid gap-3 rounded-xl border border-border/55 bg-background/45 p-3 md:grid-cols-2">
                         <div className="space-y-2">
                           <Label className="text-sm font-medium">Nova senha</Label>
                           <div className="relative">
                             <Input
                               type={showNewPassword ? 'text' : 'password'}
                               value={accountNewPassword}
                               onChange={(e) => setAccountNewPassword(e.target.value)}
                               placeholder="Deixe em branco para manter"
                               disabled={accountLoading}
                               className="h-10 rounded-lg pr-10"
                             />
                             <button
                               type="button"
                               onClick={() => setShowNewPassword((prev) => !prev)}
                               className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
                               aria-label={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}
                             >
                               {showNewPassword ? (
                                 <EyeOff className="h-4 w-4" />
                               ) : (
                                 <Eye className="h-4 w-4" />
                               )}
                             </button>
                           </div>
                         </div>
                         <div className="space-y-2">
                           <Label className="text-sm font-medium">Confirmar nova senha</Label>
                           <div className="relative">
                             <Input
                               type={showConfirmPassword ? 'text' : 'password'}
                               value={accountConfirmPassword}
                               onChange={(e) => setAccountConfirmPassword(e.target.value)}
                               placeholder="Repita a nova senha"
                               disabled={accountLoading}
                               className="h-10 rounded-lg pr-10"
                             />
                             <button
                               type="button"
                               onClick={() => setShowConfirmPassword((prev) => !prev)}
                               className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
                               aria-label={showConfirmPassword ? 'Ocultar senha' : 'Mostrar senha'}
                             >
                               {showConfirmPassword ? (
                                 <EyeOff className="h-4 w-4" />
                               ) : (
                                 <Eye className="h-4 w-4" />
                               )}
                             </button>
                           </div>
                         </div>
                       </div>
 
                       <div className="flex justify-end border-t border-border/45 pt-4">
                         <Button
                           type="button"
                           onClick={handleUpdateAccount}
                           disabled={accountLoading}
                           className="h-10 gap-2 rounded-lg px-5 text-sm"
                         >
                           {accountLoading ? 'Salvando...' : 'Salvar alterações'}
                         </Button>
                       </div>
                     </CardContent>
                  </Card>
 
                  {avatarImageSrc && (
                    <ImageCropDialog
                      open={avatarDialogOpen}
                      onOpenChange={setAvatarDialogOpen}
                      imageSrc={avatarImageSrc}
                      onCropComplete={handleAvatarCropped}
                    />
                  )}
 
                   {/* Gerenciamento legado removido da interface atual */}
                  <Card className="hidden">
                    <CardHeader className="pb-3 md:pb-6 pt-3 md:pt-6 px-3 md:px-6">
                      <CardTitle className="flex items-center gap-1.5 md:gap-2 text-sm md:text-lg">
                        <Shield className="h-4 w-4 md:h-5 md:w-5" />
                        Gerenciar Usuários
                      </CardTitle>
                      <CardDescription className="text-xs md:text-sm">
                        Controle quem tem acesso
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 md:space-y-4 pb-3 md:pb-6 px-3 md:px-6">
                      {/* Add User Form */}
                      <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                        <div className="flex-1 min-w-0">
                          <Input
                            placeholder="Email do usuário"
                            value={newUserEmail}
                            onChange={(e) => setNewUserEmail(e.target.value)}
                            type="email"
                            disabled={loading}
                          />
                        </div>
                        <Select
                          value={newUserRole}
                          onValueChange={(value: 'admin' | 'user') => setNewUserRole(value)}
                          disabled={loading}
                        >
                          <SelectTrigger className="w-32">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="user">Usuário</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button
                          onClick={handleAddUser}
                          disabled={loading || !newUserEmail}
                          className="gap-1.5 md:gap-2 h-8 md:h-10 px-3 md:px-4 text-xs md:text-sm"
                        >
                          <UserPlus className="h-3.5 w-3.5 md:h-4 md:w-4" />
                          Add
                        </Button>
                      </div>

                      {/* Users List */}
                      <div className="space-y-1.5 md:space-y-2">
                        {users.length === 0 ? (
                          <p className="text-xs md:text-sm text-muted-foreground text-center py-3 md:py-4">
                            Nenhum usuário ainda
                          </p>
                        ) : (
                          users.map((userItem) => {
                            const presence = onlineUsers.find((o) => o.user_id === userItem.id);
                            const isOnline = !!presence;
                            const lastSeen = isOnline
                              ? presence.last_active_at
                              : userLastSeen[userItem.id] ?? null;

                            return (
                              <div
                                key={userItem.id}
                                className="flex items-center justify-between p-2 md:p-3 border rounded-lg"
                              >
                                <div className="flex items-center gap-2 md:gap-3 min-w-0 flex-1">
                                  <User className="h-3.5 w-3.5 md:h-4 md:w-4 text-muted-foreground flex-shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <p className="font-medium text-xs md:text-sm truncate">
                                      {userItem.username || '(sem username)'}
                                    </p>
                                    <p className="text-[10px] md:text-xs text-muted-foreground truncate">
                                      {userItem.email ?? 'Email não disponível'}
                                    </p>
                                    <p className="text-[10px] md:text-xs text-muted-foreground">
                                      {isOnline
                                        ? 'Online agora'
                                        : lastSeen
                                          ? `Offline • Última vez online em ${new Date(lastSeen).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`
                                          : 'Offline • Nenhum registro nesta sessão'}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 md:gap-2 flex-shrink-0">
                                  <Select
                                    value={userItem.role}
                                    onValueChange={(value: 'admin' | 'user') =>
                                      handleChangeUserRole(userItem.id, value)
                                    }
                                    disabled={loading}
                                  >
                                    <SelectTrigger className="w-[92px] h-7 md:h-8 text-[10px] md:text-xs">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="user">User</SelectItem>
                                      <SelectItem value="admin">Admin</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setUserToDelete(userItem.id)}
                                    disabled={loading || userItem.id === user?.id}
                                    className="h-7 w-7 md:h-8 md:w-8 p-0"
                                  >
                                    <Trash2 className="h-3.5 w-3.5 md:h-4 md:w-4" />
                                  </Button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </CardContent>
                  </Card>


                  {/* Usuários Online em tempo real */}
                  <Card className="hidden">
                    <CardHeader>
                      <CardTitle>Usuários online (tempo real)</CardTitle>
                      <CardDescription>
                        Visualize quem está conectado agora, com horário de entrada e última atividade.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {users.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          Nenhum usuário com acesso configurado ainda.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {users.map((userItem) => {
                            const presence = onlineUsers.find((o) => o.user_id === userItem.id);
                            const isOnline = !!presence;
                            const lastSeen = isOnline
                              ? presence.last_active_at
                              : userLastSeen[userItem.id] ?? null;

                            return (
                              <div
                                key={userItem.id}
                                className="flex items-center justify-between p-3 border rounded-lg"
                              >
                                <div className="flex flex-col min-w-0">
                                  <span className="font-medium text-sm truncate">
                                    {userItem.username || '(sem username)'}
                                  </span>
                                  <span className="text-xs text-muted-foreground break-all truncate">
                                    {userItem.email ?? 'Email não disponível'}
                                  </span>
                                </div>
                                <div className="text-right text-xs text-muted-foreground">
                                  <div className={isOnline ? 'text-primary' : 'text-muted-foreground'}>
                                    {isOnline ? 'Online agora' : 'Offline'}
                                  </div>
                                  <div>
                                    {lastSeen
                                      ? `Última atividade em ${new Date(lastSeen).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`
                                      : 'Sem registros nesta sessão'}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                 </TabsContent>

                 <TabsContent value="dados" className="space-y-4 md:space-y-6">
                  {/* Importar membros via Excel */}
                  <Card>
                    <CardHeader className="pb-3 md:pb-6 pt-3 md:pt-6 px-3 md:px-6">
                      <CardTitle className="flex items-center gap-1.5 md:gap-2 text-sm md:text-lg">
                        <FileSpreadsheet className="h-4 w-4 md:h-5 md:w-5" />
                        Importar membros
                      </CardTitle>
                      <CardDescription className="text-xs md:text-sm">
                        Importe vários membros de uma vez usando uma planilha modelo (.xlsx)
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 md:space-y-4 pb-3 md:pb-6 px-3 md:px-6">
                      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                        <Button
                          type="button"
                          variant="outline"
                          className="gap-1.5 md:gap-2 h-8 md:h-10 text-xs md:text-sm"
                          onClick={handleDownloadTemplate}
                        >
                          <Download className="h-3.5 w-3.5 md:h-4 md:w-4" />
                          Baixar modelo (.xlsx)
                        </Button>
                        <p className="text-[11px] md:text-xs text-muted-foreground">
                          Campos obrigatórios: <strong>nome</strong> e <strong>faixa_etaria</strong>. Datas no
                          formato <strong>DD/MM/AAAA</strong>.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                        <Label className="text-xs md:text-sm">Arquivo para importação</Label>
                        <input
                          type="file"
                          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            void handleImportMembers(file);
                            e.target.value = "";
                          }}
                          disabled={importing}
                          className="text-xs md:text-sm"
                        />
                      </div>

                      {importSummary && (
                        <div className="text-[11px] md:text-xs text-muted-foreground border rounded-md p-2 md:p-3">
                          <p>Total de linhas na planilha: {importSummary.total}</p>
                          <p>Importados com sucesso: {importSummary.imported}</p>
                          <p>Pulados por erro ou dados faltando: {importSummary.skipped}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Backup de dados */}
                  <Card>
                    <CardHeader className="pb-3 md:pb-6 pt-3 md:pt-6 px-3 md:px-6">
                      <CardTitle className="flex items-center gap-1.5 md:gap-2 text-sm md:text-lg">
                        <Download className="h-4 w-4 md:h-5 md:w-5" />
                        Backup de dados
                      </CardTitle>
                      <CardDescription className="text-xs md:text-sm">
                        Gere um arquivo JSON com membros, reuniões, presenças, notas e lembretes, ou importe um
                        backup existente.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 md:space-y-4 pb-3 md:pb-6 px-3 md:px-6">
                      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                        <Button
                          type="button"
                          onClick={handleDownloadBackup}
                          disabled={backupLoading}
                          className="gap-1.5 md:gap-2 h-8 md:h-10 text-xs md:text-sm"
                        >
                          <Download className="h-3.5 w-3.5 md:h-4 md:w-4" />
                          {backupLoading ? "Gerando backup..." : "Gerar/atualizar backup (JSON)"}
                        </Button>
                        <p className="text-[11px] md:text-xs text-muted-foreground">
                          Recomendo gerar um novo backup antes de qualquer importação.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                        <Label className="text-xs md:text-sm">Importar backup (JSON)</Label>
                        <input
                          type="file"
                          accept="application/json"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setPendingBackupFile(file);
                            setConfirmImportOpen(true);
                            e.target.value = "";
                          }}
                          disabled={backupImporting}
                          className="text-xs md:text-sm"
                        />
                      </div>

                      {backupStatus && (
                        <p className="text-[11px] md:text-xs text-muted-foreground border rounded-md p-2 md:p-3">
                          {backupStatus}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
              </>
            )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </Tabs>

      {/* Delete User Dialog */}
      <AlertDialog
        open={!!userToDelete}
        onOpenChange={(open) => !open && setUserToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revogar acesso</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja revogar o acesso deste usuário? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              disabled={loading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {loading ? "Removendo..." : "Revogar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      {/* Confirm Import Backup Dialog */}
      <AlertDialog
        open={confirmImportOpen}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmImportOpen(false);
            setPendingBackupFile(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Importar backup</AlertDialogTitle>
            <AlertDialogDescription>
              Isso irá <strong>substituir (apagar)</strong> todos os dados do grupo ativo e restaurar exatamente o que está no arquivo de backup.
              <br/><br/>
              <strong>Recomendação:</strong> Gere um novo backup dos dados atuais antes de continuar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={backupImporting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={backupImporting || !pendingBackupFile}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!pendingBackupFile) return;
                void handleImportBackup(pendingBackupFile);
                setPendingBackupFile(null);
                setConfirmImportOpen(false);
              }}
            >
              {backupImporting ? "Importando..." : "Confirmar importação"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Configuracoes;
