import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Plus,
  Calendar,
  Eye,
  Edit,
  Filter,
  Search,
  MoreVertical,
  Handshake,
  Trash2,
  X,
  Pencil,
  CheckCircle2,
  Mic2,
  UsersRound,
  UserPlus,
  FileText,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { formatDateLocal } from "@/lib/date-utils";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { pluralS, pluralizar } from "@/lib/plural";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import { resolveHslFromCssVar } from "@/lib/resolve-color";
import { useLongPress } from "@/hooks/useLongPress";
import { useActiveGroup } from "@/hooks/useActiveGroup";
import { useMembrosQuery, useReunioesQuery } from "@/hooks/queries/useSharedQueries";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { deleteReuniaoById, useDeleteReuniao } from "@/hooks/useDeleteReuniao";
import { formatarPercentual, percentualFrequencia } from "@/lib/frequencia";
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

interface Reuniao {
  id: string;
  data: string;
  tema: string | null;
  observacoes: string | null;
  totalParticipantes?: number;
  totalRecitativos?: number;
  recitativos_individuais?: number;
  numero_visitas?: number;
  membros_presentes?: number | null;
  membros_ativos_no_registro?: number | null;
  quem_atendeu?: string | null;
  palavra_referencia?: string | null;
  oracoes?: Array<{ nome?: string; tipo?: string; membro_id?: string }> | null;
  ageGroupCounts?: Record<string, number>;
  ageGroupTotals?: Record<string, number>;
  prayingNames?: string[];
}

interface ChartData {
  name: string;
  value: number;
  color: string;
}

type MobileMeetingCardProps = {
  reuniao: Reuniao;
  isSelected: boolean;
  isExpanded: boolean;
  selectionMode: boolean;
  onEnterSelection: (id: string) => void;
  onToggleSelected: (id: string) => void;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onViewDetails: (id: string) => void;
  formatDateMobile: (date: string) => string;
  ageGroupLabels: string[];
  ageGroupColors: Record<string, string>;
};

function MobileMeetingCard({
  reuniao,
  isSelected,
  isExpanded,
  selectionMode,
  onEnterSelection,
  onToggleSelected,
  onOpen,
  onEdit,
  onDelete,
  onViewDetails,
  formatDateMobile,
  ageGroupLabels,
  ageGroupColors,
}: MobileMeetingCardProps) {
  const longPress = useLongPress({
    onLongPress: () => onEnterSelection(reuniao.id),
  });

  const groupCounts = reuniao.ageGroupCounts || {};
  const activeGroups = ageGroupLabels
    .map((label) => ({ label, value: groupCounts[label] || 0 }))
    .filter((group) => group.value > 0);
  const totalParticipantes = reuniao.totalParticipantes || 0;
  const totalRecitativos = reuniao.totalRecitativos || 0;
  const visitas = reuniao.numero_visitas || 0;
  const recitativosIndividuais = reuniao.recitativos_individuais || 0;

  return (
    <Card
      className={
        "w-full cursor-pointer rounded-3xl border border-border/55 bg-card/90 shadow-[var(--shadow-card)] backdrop-blur-sm transition-all hover:border-primary/35 active:bg-accent/25 " +
        (selectionMode && isSelected ? "border-primary bg-primary/10" : isExpanded ? "border-primary/45 bg-primary/[0.03]" : "")
      }
      data-testid={`meeting-card-${reuniao.id}`}
      aria-expanded={isExpanded}
      role="button"
      tabIndex={0}
      onClick={() => (selectionMode ? onToggleSelected(reuniao.id) : onOpen(reuniao.id))}
      onDoubleClick={() => {
        if (!selectionMode) onViewDetails(reuniao.id);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (selectionMode) {
            onToggleSelected(reuniao.id);
          } else {
            onOpen(reuniao.id);
          }
        }
      }}
      {...longPress}
    >
      <CardContent className="p-3">
        <div className="flex min-h-[76px] items-center gap-3">
          <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
            <Calendar className="h-5 w-5 text-primary" />
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="truncate text-sm font-bold text-foreground">{formatDateMobile(reuniao.data)}</h3>
            {!isExpanded ? (
              <>
                <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                  {totalParticipantes} {pluralS(totalParticipantes, "participante")}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-muted-foreground">
                  Presença: {reuniao.membros_presentes ?? 0} de {reuniao.membros_ativos_no_registro ?? 0} (
                  {formatarPercentual(
                    percentualFrequencia(
                      reuniao.membros_presentes ?? 0,
                      reuniao.membros_ativos_no_registro ?? 0,
                    ),
                  )})
                </p>
                <div className="mt-1 flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground">
                  <span>Rec:</span>
                  <span className="inline-flex min-w-6 items-center justify-center rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-primary">
                    {totalRecitativos}
                  </span>
                </div>
              </>
            ) : null}
          </div>

          {selectionMode ? (
            <div className="h-8 w-8 flex items-center justify-center" aria-hidden>
              {isSelected ? <CheckCircle2 className="h-5 w-5 text-primary" /> : null}
            </div>
          ) : null}
        </div>

        {isExpanded && !selectionMode ? (
          <div className="mt-3 space-y-2.5 rounded-2xl border border-border/55 bg-background/60 p-2.5" data-testid="meeting-summary">
            <div className="grid grid-cols-[1fr_auto] items-center gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Total de recitativos</p>
              </div>
              <div className="flex h-14 min-w-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-[var(--shadow-soft)]">
                <span className="text-2xl font-black tabular-nums">{totalRecitativos}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-muted/45 p-2">
                <UsersRound className="mb-1 h-3.5 w-3.5 text-primary" />
                <p className="text-base font-bold tabular-nums text-foreground">{totalParticipantes}</p>
                <p className="text-[10px] font-medium leading-tight text-muted-foreground">
                  {pluralS(totalParticipantes, "participante")}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/45 p-2">
                <UserPlus className="mb-1 h-3.5 w-3.5 text-primary" />
                <p className="text-base font-bold tabular-nums text-foreground">{visitas}</p>
                <p className="text-[10px] font-medium leading-tight text-muted-foreground">
                  {pluralS(visitas, "visita")}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/45 p-2">
                <Mic2 className="mb-1 h-3.5 w-3.5 text-primary" />
                <p className="text-base font-bold tabular-nums text-foreground">{recitativosIndividuais}</p>
                <p className="text-[10px] font-medium leading-tight text-muted-foreground">
                  {pluralizar(recitativosIndividuais, "individual", "individuais")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5 min-[360px]:grid-cols-2">
              {activeGroups.length > 0 ? (
                activeGroups.map((group) => (
                  <div key={group.label} className="flex items-center justify-between gap-3 rounded-xl bg-muted/35 px-2.5 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
                        style={{ backgroundColor: ageGroupColors[group.label] || "hsl(var(--primary))" }}
                      />
                      <span className="truncate text-xs font-medium text-muted-foreground">{group.label}</span>
                    </div>
                    <span className="text-xs font-bold tabular-nums text-foreground">{group.value}</span>
                  </div>
                ))
              ) : (
                <div className="rounded-xl bg-muted/35 px-2.5 py-2 text-xs text-muted-foreground">
                  Nenhum jovem presente registrado por faixa etária.
                </div>
              )}
            </div>

            <div
              className="flex items-center justify-between rounded-2xl border border-border/65 bg-background/90 p-1.5 shadow-[var(--shadow-soft)]"
              onClick={(event) => event.stopPropagation()}
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 rounded-2xl text-foreground hover:bg-accent/35"
                aria-label="Editar reunião"
                onClick={() => onEdit(reuniao.id)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 rounded-2xl text-destructive hover:bg-destructive/10 hover:text-destructive"
                aria-label="Excluir reunião"
                onClick={() => onDelete(reuniao.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 rounded-2xl bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                aria-label="Ver informações completas"
                onClick={() => onViewDetails(reuniao.id)}
              >
                <Eye className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const Reunioes = ({ __forceMobile, __forceDesktop }: { __forceMobile?: boolean; __forceDesktop?: boolean } = {}) => {
  const AGE_GROUP_COLORS = useMemo<Record<string, string>>(() => ({
    "Crianças": resolveHslFromCssVar("--faixa-criancas", "51 100% 50%"),
    "Meninos": resolveHslFromCssVar("--faixa-meninos", "138 62% 38%"),
    "Meninas": resolveHslFromCssVar("--faixa-meninas", "292 100% 32%"),
    "Moços": resolveHslFromCssVar("--faixa-mocos", "207 64% 47%"),
    "Moças": resolveHslFromCssVar("--faixa-mocas", "335 100% 42%"),
    "Recitativos": resolveHslFromCssVar("--faixa-recitativos", "210 5% 44%"),
  }), []);
  const AGE_GROUP_LABELS = ["Crianças", "Meninos", "Meninas", "Moços", "Moças"];

  const detectedMobile = useIsMobile();
  const isMobile = __forceMobile ? true : __forceDesktop ? false : detectedMobile;
  const [reunioes, setReunioes] = useState<Reuniao[]>([]);
  const [filteredReunioes, setFilteredReunioes] = useState<Reuniao[]>([]);
  const [selectedReuniao, setSelectedReuniao] = useState<Reuniao | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [sortOrder, setSortOrder] = useState<"recent" | "most" | "least">("recent");
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [ageGroupCounts, setAgeGroupCounts] = useState<Record<string, number>>({});
  const [ageChartData, setAgeChartData] = useState<ChartData[]>([]);
  const [loadingDemographics, setLoadingDemographics] = useState(false);
  const navigate = useNavigate();
  const { setConfig } = usePageHeader();
  const { activeGroupId } = useActiveGroup();
  const reunioesQuery = useReunioesQuery(activeGroupId);
  const membrosQuery = useMembrosQuery(activeGroupId);
  const queryClient = useQueryClient();
  const [quickFilter, setQuickFilter] = useState<"all" | "this-month" | "last-3-months">(
    "all",
  );
  const [expandedMeetingId, setExpandedMeetingId] = useState<string | null>(null);
  const availableYears = useMemo(
    () => Array.from(new Set(reunioes.map((reuniao) => reuniao.data.substring(0, 4)))).sort().reverse(),
    [reunioes],
  );

  // seleção por pressão (mobile)
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingBulkIds, setPendingBulkIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const formatDateMobile = (date: string) => {
    const d = new Date(date + "T00:00:00");
    const day = String(d.getDate()).padStart(2, "0");
    const month = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", month: "long" });
    const monthCap = month.charAt(0).toUpperCase() + month.slice(1);
    return `${day} de ${monthCap}`;
  };

  useEffect(() => {
    setExpandedMeetingId(null);
  }, [selectedMonth, selectedYear, sortOrder, searchTerm]);

  useEffect(() => {
    const loadDemographics = async () => {
      if (!activeGroupId || !selectedReuniao) {
        setAgeGroupCounts({});
        setAgeChartData([]);
        return;
      }

      setLoadingDemographics(true);
      try {
        const { data: presencas, error: presencasError } = await supabase
          .from("presencas")
          .select("membro_faixa_etaria")
          .eq("group_id", activeGroupId)
          .eq("reuniao_id", selectedReuniao.id);

        if (presencasError) throw presencasError;

        const counts: Record<string, number> = {
          Crianças: 0,
          Meninos: 0,
          Meninas: 0,
          Moços: 0,
          Moças: 0,
        };

        (presencas || []).forEach((presenca) => {
          const faixa = presenca.membro_faixa_etaria;
          if (faixa && counts[faixa] !== undefined) {
            counts[faixa] += 1;
          }
        });

        setAgeGroupCounts(counts);

        const chart = Object.entries(counts)
          .filter(([, value]) => value > 0)
          .map(([name, value]) => ({
            name,
            value,
            color: AGE_GROUP_COLORS[name] || "hsl(var(--primary))",
          }));

        setAgeChartData(chart);
      } catch (error) {
        console.error("Erro ao carregar distribuição por faixa etária:", error);
        setAgeGroupCounts({});
        setAgeChartData([]);
      } finally {
        setLoadingDemographics(false);
      }
    };

    loadDemographics();
  }, [AGE_GROUP_COLORS, activeGroupId, selectedReuniao]);

  useEffect(() => {
    const now = new Date();
    const thisMonth = String(now.getMonth() + 1);
    const thisYear = String(now.getFullYear());

    const mobileFiltersMenu = (
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-xl border border-border/70 bg-background/70 text-foreground hover:bg-accent/35"
            aria-label="Filtros e ordena\u00e7\u00e3o"
          >
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={18}
          className={isMobile ? "w-[calc(100vw-2rem)] max-w-[22rem] translate-x-[max(1rem,calc((100vw-22rem)/2))] rounded-3xl border border-border/55 bg-background/98 p-3 text-foreground shadow-[var(--shadow-card)] backdrop-blur-xl supports-[backdrop-filter]:bg-background/94" : "w-80 rounded-2xl border border-border/70 bg-popover p-3 text-popover-foreground shadow-[var(--shadow-elevated)]"}
        >
          <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="text-xs font-semibold text-foreground">{"Filtros e ordena\u00e7\u00e3o"}</div>

            <div className="space-y-1.5">
              <Label className="text-xs">{"Per\u00edodo"}</Label>
              <Select
                value={quickFilter}
                onValueChange={(value: "all" | "this-month" | "last-3-months") => {
                  setQuickFilter(value);
                  if (value === "all") {
                    setSelectedMonth("all");
                    setSelectedYear("all");
                  } else if (value === "this-month") {
                    setSelectedMonth(thisMonth);
                    setSelectedYear(thisYear);
                  } else if (value === "last-3-months") {
                    setSelectedMonth("all");
                    setSelectedYear("all");
                  }
                }}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Período" />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectItem value="all">Todas</SelectItem>
                  <SelectItem value="this-month">Este mês</SelectItem>
                  <SelectItem value="last-3-months">Últimos 3 meses</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Mês</Label>
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Todos os meses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os meses</SelectItem>
                  {MONTH_NAMES.map((month, index) => (
                    <SelectItem key={index + 1} value={String(index + 1)}>
                      {month}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Ano</Label>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Todos os anos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os anos</SelectItem>
                  {availableYears.map((year) => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Ordenar por</Label>
              <Select value={sortOrder} onValueChange={(v: "recent" | "most" | "least") => setSortOrder(v)}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Mais recente</SelectItem>
                  <SelectItem value="most">Mais presentes</SelectItem>
                  <SelectItem value="least">Menos presentes</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    );

    const clearSelection = () => {
      setSelectionMode(false);
      setSelectedIds([]);
    };

    const handleEditSelected = () => {
      if (selectedIds.length !== 1) return;
      navigate(`/reunioes/${selectedIds[0]}`);
    };

    const handleDeleteSelected = () => {
      if (selectedIds.length === 0 || !activeGroupId) return;
      setPendingBulkIds([...selectedIds]);
    };

    const selectionActions = (
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-xl border border-border/70 bg-background/70 text-foreground hover:bg-accent/35"
          onClick={clearSelection}
          aria-label="Cancelar seleção"
        >
          <X className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-xl border border-border/70 bg-background/70 text-foreground hover:bg-accent/35"
          onClick={handleDeleteSelected}
          aria-label="Excluir selecionadas"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-xl border border-border/70 bg-background/70 text-foreground hover:bg-accent/35"
          onClick={handleEditSelected}
          disabled={selectedIds.length !== 1}
          aria-label="Editar selecionada"
          title={selectedIds.length !== 1 ? "Selecione exatamente 1 reunião" : "Editar"}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </div>
    );

    setConfig({
      title: selectionMode ? `${selectedIds.length} selecionada(s)` : "Reuniões",
      icon: Handshake,
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Reuniões" }],
      showBackButton: true,
      backTo: "/",
      mobileSearch: {
            value: searchTerm,
            onChange: setSearchTerm,
            placeholder: "Buscar...",
            menu: selectionMode ? selectionActions : mobileFiltersMenu,
          },
      mobilePrimaryAction: isMobile && !selectionMode
        ? {
            label: "Nova reuni\u00e3o",
            icon: Plus,
            onClick: () => navigate("/reunioes/nova"),
          }
        : undefined,
      primaryActions: !isMobile ? (
        <Button
          size="sm"
          className="gap-1.5 text-xs md:text-sm"
          onClick={() => navigate("/reunioes/nova")}
        >
          <Plus className="h-3.5 w-3.5" />
          Nova reunião
        </Button>
      ) : null,
      secondaryActions: !isMobile ? (
        <Select
          value={quickFilter}
          onValueChange={(value: "all" | "this-month" | "last-3-months") => {
            setQuickFilter(value);
            if (value === "all") {
              setSelectedMonth("all");
              setSelectedYear("all");
            } else if (value === "this-month") {
              setSelectedMonth(thisMonth);
              setSelectedYear(thisYear);
            } else if (value === "last-3-months") {
              setSelectedMonth("all");
              setSelectedYear("all");
            }
          }}
        >
          <SelectTrigger className="h-8 w-40 text-xs">
            <SelectValue placeholder="Período" />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="all">Todas</SelectItem>
            <SelectItem value="this-month">Este mês</SelectItem>
            <SelectItem value="last-3-months">Últimos 3 meses</SelectItem>
          </SelectContent>
        </Select>
      ) : null,
    });

    return () => setConfig(null);
  }, [
    navigate,
    setConfig,
    isMobile,
    quickFilter,
    selectedMonth,
    selectedYear,
    sortOrder,
    searchTerm,
    selectionMode,
    selectedIds,
    selectedReuniao,
    activeGroupId,
    availableYears,
  ]);

  // Etapa 6.1: sincroniza com cache compartilhado (React Query).
  useEffect(() => {
    if (!activeGroupId) {
      setReunioes([]);
      setFilteredReunioes([]);
      setSelectedReuniao(null);
      setLoading(false);
      return;
    }

    if (reunioesQuery.isLoading || membrosQuery.isLoading) {
      setLoading(true);
      return;
    }

    if (reunioesQuery.error || membrosQuery.error) {
      console.error("Erro ao carregar reuniões:", reunioesQuery.error || membrosQuery.error);
      toast.error("Erro ao carregar reuniões");
      setLoading(false);
      return;
    }

    const data = reunioesQuery.data ?? [];
    const membrosCadastrados = membrosQuery.data ?? [];
    let cancelled = false;

    const enrich = async () => {
      setLoading(true);
      try {
        const ageGroupTotals: Record<string, number> = {
          Crianças: 0,
          Meninos: 0,
          Meninas: 0,
          Moços: 0,
          Moças: 0,
        };

        (membrosCadastrados || [])
          .filter((membro: any) => membro.ativo !== false)
          .forEach((membro: any) => {
            const faixa = membro.faixa_etaria;
            if (faixa && ageGroupTotals[faixa] !== undefined) {
              ageGroupTotals[faixa] += 1;
            }
          });

        const reunioesWithCount = await Promise.all(
          (data || []).map(async (reuniao: any) => {
            const { data: presencas } = await supabase
              .from("presencas")
              .select("id, membro_faixa_etaria, membro_nome, orou")
              .eq("group_id", activeGroupId)
              .eq("reuniao_id", reuniao.id);

            const totalMembros = presencas?.length || 0;
            const totalVisitas = reuniao.numero_visitas || 0;
            const totalRecitativos = reuniao.recitativos_individuais || 0;
            const counts: Record<string, number> = {
              Crianças: 0,
              Meninos: 0,
              Meninas: 0,
              Moços: 0,
              Moças: 0,
            };

            (presencas || []).forEach((presenca: any) => {
              const faixa = presenca.membro_faixa_etaria;
              if (faixa && counts[faixa] !== undefined) {
                counts[faixa] += 1;
              }
            });

            const prayingNames = (presencas || [])
              .filter((presenca: any) => Boolean(presenca.orou))
              .map((presenca: any) => presenca.membro_nome)
              .filter(Boolean);

            return {
              ...reuniao,
              totalParticipantes: totalMembros + totalVisitas,
              totalRecitativos: totalMembros + totalVisitas + totalRecitativos,
              ageGroupCounts: counts,
              ageGroupTotals,
              prayingNames,
            } as Reuniao & { totalParticipantes: number; totalRecitativos: number };
          }),
        );

        if (cancelled) return;
        setReunioes(reunioesWithCount);
      } catch (error) {
        console.error("Erro ao carregar reuniões:", error);
        if (!cancelled) toast.error("Erro ao carregar reuniões");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void enrich();
    return () => {
      cancelled = true;
    };
  }, [activeGroupId, reunioesQuery.data, reunioesQuery.isLoading, reunioesQuery.error, membrosQuery.data, membrosQuery.isLoading, membrosQuery.error]);

  // Mantém loadReunioes como gatilho de invalidação do cache.
  const loadReunioes = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.reunioes(activeGroupId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.membros(activeGroupId) });
  }, [activeGroupId, queryClient]);

  const applyFiltersAndSort = useCallback(() => {
    let filtered = [...reunioes];

    if (selectedMonth && selectedMonth !== "all") {
      const monthNum = selectedMonth.padStart(2, "0");
      filtered = filtered.filter((r) => {
        const rMonth = r.data.substring(5, 7);
        return rMonth === monthNum;
      });
    }

    if (selectedYear && selectedYear !== "all") {
      filtered = filtered.filter((r) => {
        const rYear = r.data.substring(0, 4);
        return rYear === selectedYear;
      });
    }

    const normalizeSearch = (value: string) =>
      value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

    const term = normalizeSearch(searchTerm);
    if (term) {
      filtered = filtered.filter((r) => {
        const tema = normalizeSearch(r.tema || "");
        const dataBr = normalizeSearch(formatDateLocal(r.data));
        const dataIso = r.data.toLowerCase();
        const day = Number(r.data.substring(8, 10));
        const month = Number(r.data.substring(5, 7));
        const typedNumber = /^\d{1,2}$/.test(term) ? Number(term) : null;
        const monthName = normalizeSearch(MONTH_NAMES[month - 1] || "");

        return (
          tema.includes(term) ||
          dataBr.includes(term) ||
          dataIso.includes(term) ||
          (typedNumber !== null && typedNumber >= 1 && typedNumber <= 31 && day === typedNumber) ||
          (!!monthName && monthName.includes(term))
        );
      });
    }

    if (sortOrder === "most") {
      filtered.sort((a, b) => (b.totalParticipantes || 0) - (a.totalParticipantes || 0));
    } else if (sortOrder === "least") {
      filtered.sort((a, b) => (a.totalParticipantes || 0) - (b.totalParticipantes || 0));
    } else {
      filtered.sort((a, b) => b.data.localeCompare(a.data));
    }

    setFilteredReunioes(filtered);

    if (!isMobile) {
      setSelectedReuniao((current) => {
        if (!current) return null;
        return filtered.some((reuniao) => reuniao.id === current.id) ? current : null;
      });
    }
  }, [isMobile, reunioes, searchTerm, selectedMonth, selectedYear, sortOrder]);

  useEffect(() => {
    applyFiltersAndSort();
  }, [applyFiltersAndSort]);

  const { deleting, deleteReuniao } = useDeleteReuniao((deletedId) => {
    setReunioes((prev) => prev.filter((r) => r.id !== deletedId));
    setFilteredReunioes((prev) => prev.filter((r) => r.id !== deletedId));
    setSelectedReuniao((current) => (current?.id === deletedId ? null : current));
    setSelectedIds((prev) => prev.filter((item) => item !== deletedId));
    setPendingDeleteId(null);
  });

  const handleDeleteReuniao = (id: string) => setPendingDeleteId(id);

  const deleteReuniaoDialog = (
    <AlertDialog
            open={pendingDeleteId !== null}
            onOpenChange={(open) => {
              if (!open) setPendingDeleteId(null);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
                <AlertDialogDescription>
                  Tem certeza que deseja excluir esta reunião? Esta ação não pode ser desfeita e todos os
                  registros de presença serão removidos.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  disabled={deleting}
                  onClick={() => {
                    if (pendingDeleteId) void deleteReuniao(pendingDeleteId, activeGroupId);
                  }}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Excluir
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
  );

  const handleConfirmBulkDelete = async () => {
    if (pendingBulkIds.length === 0 || !activeGroupId || bulkDeleting) return;
    const ids = pendingBulkIds;
    setBulkDeleting(true);
    try {
      for (const id of ids) {
        await deleteReuniaoById(id, activeGroupId);
      }
      toast.success(
        ids.length === 1 ? "Reunião excluída com sucesso." : "Reuniões excluídas com sucesso.",
      );
      setReunioes((prev) => prev.filter((r) => !ids.includes(r.id)));
      setFilteredReunioes((prev) => prev.filter((r) => !ids.includes(r.id)));
      setSelectedReuniao((current) => (current && ids.includes(current.id) ? null : current));
      setPendingBulkIds([]);
      setSelectionMode(false);
      setSelectedIds([]);
      void loadReunioes();
    } catch (error) {
      console.error("Erro ao excluir reuniões:", error);
      toast.error("Erro ao excluir reuniões. Tente novamente.");
      setPendingBulkIds([]);
      await loadReunioes();
    } finally {
      setBulkDeleting(false);
    }
  };

  const bulkDeleteDialog = (
    <AlertDialog
      open={pendingBulkIds.length > 0}
      onOpenChange={(open) => {
        if (!open && !bulkDeleting) setPendingBulkIds([]);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
          <AlertDialogDescription>
            Tem certeza que deseja excluir {pendingBulkIds.length} reuni
            {pendingBulkIds.length === 1 ? "ão" : "ões"}? Esta ação não pode ser desfeita e todos os
            registros de presença também serão removidos.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={bulkDeleting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={bulkDeleting}
            onClick={() => void handleConfirmBulkDelete()}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Excluir
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  const getMeetingTitle = (reuniao: Reuniao) => formatDateLocal(reuniao.data);

  // Etapa 2: número congelado da reunião, no formato "6 de 9 (67%)".
  const getFrequenciaLabel = (reuniao: Reuniao) =>
    `${reuniao.membros_presentes ?? 0} de ${reuniao.membros_ativos_no_registro ?? 0} (${formatarPercentual(
      percentualFrequencia(reuniao.membros_presentes ?? 0, reuniao.membros_ativos_no_registro ?? 0),
    )})`;

  const getPrayerNames = (reuniao: Reuniao) => {
    const names = [
      ...(reuniao.prayingNames || []),
      ...((reuniao.oracoes || []).map((oracao) => oracao?.nome).filter(Boolean) as string[]),
    ];
    return Array.from(new Set(names));
  };

  const buildMeetingSummary = (reuniao: Reuniao) => {
    const participantes = reuniao.totalParticipantes || 0;
    const recitativos = reuniao.totalRecitativos || 0;
    const visitas = reuniao.numero_visitas || 0;
    const individuais = reuniao.recitativos_individuais || 0;
    const prayerNames = getPrayerNames(reuniao);
    const destaques = AGE_GROUP_LABELS
      .map((label) => ({ label, value: reuniao.ageGroupCounts?.[label] || 0 }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);
    const faixaDestaque = destaques[0];

    const frases = [
      `A reunião de ${getMeetingTitle(reuniao)} registrou ${participantes} participante${participantes === 1 ? "" : "s"} e ${recitativos} recitativo${recitativos === 1 ? "" : "s"} no total.`,
    ];

    if (prayerNames.length) {
      frases.push(`O momento de oração foi conduzido por ${prayerNames.slice(0, 3).join(", ")}${prayerNames.length > 3 ? ` e mais ${prayerNames.length - 3}` : ""}.`);
    }

    if (reuniao.quem_atendeu) {
      frases.push(`${reuniao.quem_atendeu} ficou responsável pelo atendimento.`);
    }

    if (faixaDestaque) {
      frases.push(`A maior presença foi de ${faixaDestaque.label}, com ${faixaDestaque.value} membro${faixaDestaque.value === 1 ? "" : "s"} presente${faixaDestaque.value === 1 ? "" : "s"}.`);
    }

    if (visitas > 0 || individuais > 0) {
      frases.push(`Também houve ${visitas} visita${visitas === 1 ? "" : "s"} e ${individuais} recitativo${individuais === 1 ? "" : "s"} individual${individuais === 1 ? "" : "is"}.`);
    }

    if (reuniao.observacoes?.trim()) {
      frases.push(`Comentário especial: ${reuniao.observacoes.trim()}`);
    }

    return frases.join(" ");
  };

  const renderMeetingSummary = (reuniao: Reuniao) => {
    const participantes = reuniao.totalParticipantes || 0;
    const recitativos = reuniao.totalRecitativos || 0;
    const visitas = reuniao.numero_visitas || 0;
    const individuais = reuniao.recitativos_individuais || 0;
    const prayerNames = getPrayerNames(reuniao);
    const destaques = AGE_GROUP_LABELS
      .map((label) => ({ label, value: reuniao.ageGroupCounts?.[label] || 0 }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);
    const faixaDestaque = destaques[0];

    return (
      <>
        A reunião de <strong>{getMeetingTitle(reuniao)}</strong> registrou{" "}
        <strong>{participantes} participante{participantes === 1 ? "" : "s"}</strong> e{" "}
        <strong>{recitativos} recitativo{recitativos === 1 ? "" : "s"}</strong> no total.
        {prayerNames.length ? (
          <>
            {" "}O momento de oração foi conduzido por <strong>{prayerNames.slice(0, 3).join(", ")}{prayerNames.length > 3 ? ` e mais ${prayerNames.length - 3}` : ""}</strong>.
          </>
        ) : null}
        {reuniao.quem_atendeu ? (
          <>
            {" "}<strong>{reuniao.quem_atendeu}</strong> ficou responsável pelo atendimento.
          </>
        ) : null}
        {faixaDestaque ? (
          <>
            {" "}A maior presença foi de <strong>{faixaDestaque.label}</strong>, com{" "}
            <strong>{faixaDestaque.value} membro{faixaDestaque.value === 1 ? "" : "s"} presente{faixaDestaque.value === 1 ? "" : "s"}</strong>.
          </>
        ) : null}
        {visitas > 0 || individuais > 0 ? (
          <>
            {" "}Também houve <strong>{visitas} visita{visitas === 1 ? "" : "s"}</strong> e{" "}
            <strong>{individuais} recitativo{individuais === 1 ? "" : "s"} individual{individuais === 1 ? "" : "is"}</strong>.
          </>
        ) : null}
        {reuniao.observacoes?.trim() ? (
          <>
            {" "}Comentário especial: <strong>{reuniao.observacoes.trim()}</strong>
          </>
        ) : null}
      </>
    );
  };

  const getMeetingAttendanceBars = (reuniao: Reuniao) =>
    AGE_GROUP_LABELS.map((label) => {
      const presentes = reuniao.ageGroupCounts?.[label] || 0;
      const total = reuniao.ageGroupTotals?.[label] || 0;
      const percentage = total ? Math.round((presentes / total) * 100) : 0;
      return {
        label,
        presentes,
        total,
        percentage,
        color: AGE_GROUP_COLORS[label] || "hsl(var(--primary))",
      };
    });

  const isSplitView = !isMobile && !!selectedReuniao;

  if (!isMobile) {
    const desktopSplit = Boolean(selectedReuniao);

    return (
      <div className="h-full w-full overflow-hidden bg-background">
        <div className={`grid h-full min-h-0 gap-3 p-3 ${desktopSplit ? "grid-cols-[minmax(20rem,0.86fr)_minmax(36rem,1.7fr)]" : "grid-cols-1"}`}>
          <Card className="min-h-0 overflow-hidden rounded-[20px] border-border/60 bg-card/90 shadow-none">
            <CardHeader className="px-4 pb-3 pt-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg">Reuniões Registradas</CardTitle>
                  <p className="text-sm text-muted-foreground">{loading ? "Carregando…" : `${filteredReunioes.length} ${filteredReunioes.length === 1 ? "reunião" : "reuniões"} encontrada${filteredReunioes.length === 1 ? "" : "s"}`}</p>
                </div>
                <span className="flex h-9 min-w-9 items-center justify-center rounded-full bg-secondary px-3 text-sm font-bold tabular-nums text-foreground">
                  {loading ? <Skeleton className="h-4 w-6" /> : filteredReunioes.length}
                </span>
              </div>
            </CardHeader>
            <CardContent className="min-h-0 px-4 pb-4 pt-1">
              <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-1 pr-2 scrollbar-thin">
                {loading ? (
                  Array.from({ length: 8 }).map((_, index) => (
                    <div key={index} className="flex min-h-[5.25rem] w-full items-center gap-4 rounded-2xl border border-border/55 bg-background/45 p-3">
                      <Skeleton className="h-12 w-12 rounded-xl" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-3 w-2/3" />
                        <Skeleton className="h-2.5 w-4/5" />
                      </div>
                    </div>
                  ))
                ) : filteredReunioes.length ? (
                  filteredReunioes.map((reuniao) => {
                    const active = selectedReuniao?.id === reuniao.id;
                    return (
                      <button
                        key={reuniao.id}
                        type="button"
                        className={`group flex min-h-[5.35rem] w-full items-center gap-4 rounded-2xl border p-3 text-left outline-none transition-all hover:border-primary/50 hover:bg-secondary/45 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/70 ${active ? "border-primary bg-primary/10 ring-1 ring-inset ring-primary/55" : "border-border/55 bg-background/50"}`}
                        onClick={() => setSelectedReuniao((current) => current?.id === reuniao.id ? null : reuniao)}
                      >
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
                          <Calendar className="h-6 w-6" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-base font-extrabold text-foreground">{getMeetingTitle(reuniao)}</span>
                          <span className="mt-1 block truncate text-sm font-medium text-muted-foreground">
                            {reuniao.totalParticipantes || 0} {pluralS(reuniao.totalParticipantes || 0, "participante")} | Total de recitativos: {reuniao.totalRecitativos || 0}
                          </span>
                          <span className="mt-0.5 block truncate text-xs font-semibold text-muted-foreground">
                            Presença: {getFrequenciaLabel(reuniao)}
                          </span>
                        </span>
                        <MoreVertical className="h-4 w-4 shrink-0 text-muted-foreground opacity-70 transition-opacity group-hover:opacity-100" />
                      </button>
                    );
                  })
                ) : (
                  <div className="col-span-full flex h-full min-h-[18rem] flex-col items-center justify-center rounded-3xl border border-dashed border-border/60 text-center">
                    <Calendar className="mb-3 h-10 w-10 text-muted-foreground" />
                    <p className="font-semibold text-foreground">Nenhuma reunião encontrada</p>
                    <p className="text-sm text-muted-foreground">Ajuste a busca ou os filtros da barra superior.</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {selectedReuniao ? (
            <Card className="flex min-h-0 flex-col overflow-hidden rounded-[20px] border-border/60 bg-card/90 shadow-none">
              <CardHeader className="px-4 pb-3 pt-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-muted-foreground">
                      Presença: {getFrequenciaLabel(selectedReuniao)}
                    </p>
                    <p className="text-sm font-semibold text-muted-foreground">Reunião de</p>
                    <CardTitle className="text-2xl leading-tight">{getMeetingTitle(selectedReuniao)}</CardTitle>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="member-card-action member-card-action-danger"
                      onClick={() => handleDeleteReuniao(selectedReuniao.id)}
                      aria-label="Excluir reunião"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="member-card-action-label">Excluir</span>
                    </button>
                    <button
                      type="button"
                      className="member-card-action"
                      onClick={() => navigate(`/reunioes/${selectedReuniao.id}`)}
                      aria-label="Editar reunião"
                    >
                      <Edit className="h-4 w-4" />
                      <span className="member-card-action-label">Editar</span>
                    </button>
                    <button
                      type="button"
                      className="member-card-action"
                      onClick={() => navigate(`/reunioes/visualizar/${selectedReuniao.id}`)}
                      aria-label="Ver informações completas da reunião"
                    >
                      <FileText className="h-4 w-4" />
                      <span className="member-card-action-label">Informações</span>
                    </button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 pt-0 scrollbar-thin">
                <section className="rounded-2xl border border-border/60 bg-background/50 p-4">
                  <h3 className="text-xl font-extrabold text-foreground">Resumo da Reunião</h3>
                  <p className="mt-2 text-base font-medium leading-relaxed text-muted-foreground [&_strong]:font-extrabold [&_strong]:text-foreground">
                    {renderMeetingSummary(selectedReuniao)}
                  </p>
                </section>

                <section className="grid min-h-[24rem] flex-1 grid-cols-[minmax(17rem,0.72fr)_minmax(28rem,1.28fr)] gap-4">
                  <div className="flex min-h-0 flex-col rounded-2xl border border-border/60 bg-background/50 p-4">
                    <h3 className="text-xl font-extrabold text-foreground">Recitativos</h3>
                    <div className="mt-4 flex-1 space-y-3">
                      {[
                        ...AGE_GROUP_LABELS.map((label) => ({ label, value: selectedReuniao.ageGroupCounts?.[label] || 0, color: AGE_GROUP_COLORS[label] })),
                        { label: "Visitas", value: selectedReuniao.numero_visitas || 0, color: AGE_GROUP_COLORS.Recitativos },
                      ].map((item) => (
                        <div key={item.label} className="flex items-center justify-between gap-4">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="h-4 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                            <span className="truncate text-base font-semibold text-foreground">{item.label}</span>
                          </div>
                          <span className="text-base font-extrabold tabular-nums text-foreground">{String(item.value).padStart(2, "0")}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex items-center justify-between rounded-xl bg-secondary px-4 py-3">
                      <span className="text-base font-extrabold text-foreground">Total geral:</span>
                      <span className="text-3xl font-black tabular-nums text-foreground">{selectedReuniao.totalRecitativos || 0}</span>
                    </div>
                  </div>

                  <div className="flex min-h-0 flex-col rounded-2xl border border-border/60 bg-background/50 p-4">
                    <div className="mb-4 flex items-center justify-between">
                      <h3 className="text-xl font-extrabold text-foreground">Presença por faixa</h3>
                      <span className="text-sm font-semibold text-muted-foreground">Presentes / cadastrados</span>
                    </div>
                    <div className="flex min-h-0 flex-1 items-stretch justify-between gap-4">
                      {getMeetingAttendanceBars(selectedReuniao).map((item) => (
                        <div key={item.label} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                          <div className="flex min-h-[14rem] w-full max-w-[5.25rem] flex-1 items-end overflow-hidden rounded-2xl bg-secondary">
                            <div
                              className="w-full rounded-2xl transition-all"
                              style={{
                                height: `${Math.max(item.percentage, item.presentes > 0 ? 8 : 0)}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                          <div className="w-full rounded-xl border border-border/60 bg-card/70 px-2 py-2.5 text-center">
                            <p className="truncate text-sm font-extrabold text-foreground">{item.label}</p>
                            <p className="text-xs font-semibold text-muted-foreground">
                              {item.percentage}% · {item.presentes}/{item.total}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              </CardContent>
            </Card>
          ) : null}
        </div>
        {deleteReuniaoDialog}
        {bulkDeleteDialog}
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-background overflow-hidden">
      <div className="flex flex-col h-full w-full px-2.5 md:px-6 lg:px-8 py-3 md:py-6 space-y-3 md:space-y-6">
        {!isMobile ? (
          <Card>
            <CardContent className="py-3 md:py-4">
              <div className="space-y-3">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <Filter className="h-4 w-4 text-primary" />
                    <h3 className="font-semibold text-sm">Filtros</h3>
                    {filteredReunioes.length > 0 && !loading && (
                      <span className="ml-auto text-xs text-muted-foreground">
                        {filteredReunioes.length} reunião
                        {filteredReunioes.length > 1 && "s"}
                      </span>
                    )}
                  </div>

                  <div className="w-full md:w-64">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Buscar por tema ou data..."
                        className="pl-8 h-8 text-xs md:h-9 md:text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Mês</Label>
                    <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                      <SelectTrigger className="h-8 text-xs md:h-9 md:text-sm">
                        <SelectValue placeholder="Todos os meses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os meses</SelectItem>
                        {MONTH_NAMES.map((month, index) => (
                          <SelectItem key={index + 1} value={String(index + 1)}>
                            {month}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Ano</Label>
                    <Select value={selectedYear} onValueChange={setSelectedYear}>
                      <SelectTrigger className="h-8 text-xs md:h-9 md:text-sm">
                        <SelectValue placeholder="Todos os anos" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os anos</SelectItem>
                        {availableYears.map((year) => (
                          <SelectItem key={year} value={year}>
                            {year}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Ordenar por</Label>
                    <Select
                      value={sortOrder}
                      onValueChange={(v: "recent" | "most" | "least") => setSortOrder(v)}
                    >
                      <SelectTrigger className="h-8 text-xs md:h-9 md:text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="recent">Mais recente</SelectItem>
                        <SelectItem value="most">Mais presentes</SelectItem>
                        <SelectItem value="least">Menos presentes</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <div className="flex-1 min-h-0 mt-2 md:mt-3">
          {isSplitView ? (
            <ResizablePanelGroup
              direction="horizontal"
              className="h-full min-h-[380px] md:min-h-[480px]"
            >
              <ResizablePanel defaultSize={40} minSize={28}>
                <div className="space-y-3 pr-1 md:pr-2 h-full overflow-y-auto pb-16 md:pb-4 scrollbar-thin">
                  {loading && (
                    <>
                      {[1, 2, 3].map((i) => (
                        <Card
                          key={i}
                          className="shadow-[var(--shadow-soft)] border-border/50"
                        >
                          <CardContent
                            className={
                              isMobile
                                ? "flex items-center gap-3 p-3"
                                : "flex items-center gap-4 p-4"
                            }
                          >
                            <div
                              className={
                                isMobile
                                  ? "h-10 w-10 rounded-full bg-muted flex items-center justify-center flex-shrink-0"
                                  : "h-12 w-12 rounded-full bg-muted flex items-center justify-center flex-shrink-0"
                              }
                            >
                              <Skeleton
                                className={
                                  isMobile ? "h-5 w-5 rounded-full" : "h-6 w-6 rounded-full"
                                }
                              />
                            </div>
                            <div className="flex-1 min-w-0 space-y-2">
                              <Skeleton className="h-4 w-1/3" />
                              <Skeleton className="h-3 w-2/3" />
                              {!isMobile && <Skeleton className="h-3 w-1/2" />}
                            </div>
                            <div className="flex gap-2">
                              <Skeleton
                                className={
                                  isMobile
                                    ? "h-8 w-8 rounded-md"
                                    : "h-9 w-9 rounded-md"
                                }
                              />
                              <Skeleton
                                className={
                                  isMobile
                                    ? "h-8 w-8 rounded-md"
                                    : "h-9 w-9 rounded-md"
                                }
                              />
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </>
                  )}

                  {!loading &&
                    filteredReunioes.map((reuniao) => (
                      <Card
                        key={reuniao.id}
                        className={`shadow-[var(--shadow-soft)] border-border/50 hover:shadow-[var(--shadow-elevated)] transition-all cursor-pointer ${
                          selectedReuniao?.id === reuniao.id
                            ? "border-primary bg-primary/5"
                            : ""
                        }`}
                        onClick={() => setSelectedReuniao(reuniao)}
                      >
                        <CardContent
                          className={
                            isMobile
                              ? "flex items-center gap-3 p-3"
                              : "flex items-center gap-4 p-4"
                          }
                        >
                          <div
                            className={
                              isMobile
                                ? "h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0"
                                : "h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0"
                            }
                          >
                            <Calendar
                              className={
                                isMobile ? "h-5 w-5 text-primary" : "h-6 w-6 text-primary"
                              }
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3
                              className={
                                isMobile
                                  ? "text-sm font-semibold text-foreground"
                                  : "font-semibold text-foreground"
                              }
                            >
                              {isMobile
                                ? formatDateMobile(reuniao.data)
                                : formatDateLocal(reuniao.data)}
                            </h3>
                            {!isMobile && (
                              <>
                                <p className="text-sm text-muted-foreground truncate">
                                  {reuniao.tema || "Sem tema definido"}
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">
                                  {reuniao.totalParticipantes} {pluralS(reuniao.totalParticipantes || 0, "participante")}
                                  <span className="ml-2 text-green-600 font-semibold">
                                    | Total Rec: {reuniao.totalRecitativos}
                                  </span>
                                </p>
                              </>
                            )}
                            {isMobile && (
                              <>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  {reuniao.totalParticipantes} {pluralS(reuniao.totalParticipantes || 0, "participante")}
                                </p>
                                <p className="text-[10px] text-green-600 font-semibold">
                                  Rec: {reuniao.totalRecitativos}
                                </p>
                              </>
                            )}
                          </div>
                          <div
                            className="flex items-start justify-end"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={isMobile ? "h-8 w-8" : "h-9 w-9"}
                                >
                                  <MoreVertical className={isMobile ? "h-3 w-3" : "h-4 w-4"} />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() =>
                                    navigate(`/reunioes/visualizar/${reuniao.id}`)
                                  }
                                >
                                  Visualizar
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => navigate(`/reunioes/${reuniao.id}`)}
                                >
                                  Editar
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() =>
                                    handleDeleteReuniao(reuniao.id)
                                  }
                                >
                                  Excluir
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </CardContent>
                      </Card>
                    ))}

                  {!loading && filteredReunioes.length === 0 && (
                    <div className="text-center py-12">
                      <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">
                        {"Nenhuma reuni\u00e3o encontrada com os filtros selecionados"}
                      </p>
                    </div>
                  )}
                </div>
              </ResizablePanel>

              <ResizableHandle withHandle className="mx-2" />

              <ResizablePanel defaultSize={60} minSize={40}>
                <div className="h-full overflow-y-auto pt-2 md:pt-3 pb-16 md:pb-4 scrollbar-thin pr-1 md:pr-2">
                  {selectedReuniao ? (
                    <Card className="shadow-[var(--shadow-soft)] border-border/50">
                      <CardHeader>
                        <CardTitle className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            <p className="text-sm text-muted-foreground">Detalhes da reunião</p>
                            <h2 className="text-xl font-bold text-foreground">
                              {formatDateLocal(selectedReuniao.data)}
                            </h2>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => navigate(`/reunioes/visualizar/${selectedReuniao.id}`)}
                              className="gap-1"
                            >
                              <Eye className="h-4 w-4" />
                              Ver detalhes completos
                            </Button>
                            <Button
                              variant="default"
                              size="sm"
                              onClick={() => navigate(`/reunioes/${selectedReuniao.id}`)}
                              className="gap-1"
                            >
                              <Edit className="h-4 w-4" />
                              Editar
                            </Button>
                          </div>
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div>
                          <p className="text-sm text-muted-foreground">Tema</p>
                          <p className="font-medium">
                            {selectedReuniao.tema || "Sem tema definido"}
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div className="rounded-lg bg-muted/40 p-3">
                            <p className="text-xs text-muted-foreground">Participantes</p>
                            <p className="text-lg font-bold text-foreground">
                              {selectedReuniao.totalParticipantes}
                            </p>
                          </div>
                          <div className="rounded-lg bg-muted/40 p-3">
                            <p className="text-xs text-muted-foreground">Total recitativos</p>
                            <p className="text-lg font-bold text-foreground">
                              {selectedReuniao.totalRecitativos}
                            </p>
                          </div>
                          {typeof selectedReuniao.recitativos_individuais === "number" && (
                            <div className="rounded-lg bg-muted/40 p-3">
                              <p className="text-xs text-muted-foreground">Recitativos individuais</p>
                              <p className="text-lg font-bold text-foreground">
                                {selectedReuniao.recitativos_individuais}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
                          <div className="space-y-2">
                            <p className="text-sm font-semibold text-muted-foreground">
                              Distribuição por faixa etária
                            </p>
                            <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm">
                              {AGE_GROUP_LABELS.map((label) => (
                                <div
                                  key={label}
                                  className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-2 gap-3"
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="h-2.5 w-2.5 rounded-full"
                                      style={{ backgroundColor: AGE_GROUP_COLORS[label] }}
                                    />
                                    <span className="text-muted-foreground">{label}</span>
                                  </div>
                                  <span className="font-semibold text-foreground">
                                    {ageGroupCounts[label] ?? 0}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="h-40 sm:h-48">
                            {loadingDemographics ? (
                              <div className="w-full h-full rounded-lg bg-muted/40 animate-pulse" />
                            ) : ageChartData.length > 0 ? (
                              <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                  <Pie
                                    data={ageChartData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={40}
                                    outerRadius={70}
                                    paddingAngle={4}
                                    dataKey="value"
                                  >
                                    {ageChartData.map((entry, index) => (
                                      <Cell key={index} fill={entry.color} />
                                    ))}
                                  </Pie>
                                  <Tooltip
                                    formatter={(value: number, name: string) => [
                                      `${value} ${pluralS(Number(value), "presente")}`,
                                      name,
                                    ]}
                                    contentStyle={{
                                      backgroundColor: "hsl(var(--card))",
                                      border: "1px solid hsl(var(--border))",
                                      borderRadius: "var(--radius)",
                                    }}
                                  />
                                </PieChart>
                              </ResponsiveContainer>
                            ) : (
                              <div className="flex items-center justify-center h-full text-xs text-muted-foreground text-center px-4">
                                Nenhum dado de faixa etária para esta reunião.
                              </div>
                            )}
                          </div>
                        </div>

                        {selectedReuniao.observacoes && (
                          <div>
                            <p className="text-sm text-muted-foreground mb-1">Observações</p>
                            <p className="text-sm leading-relaxed whitespace-pre-line">
                              {selectedReuniao.observacoes}
                            </p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
                      {"Selecione uma reuni\u00e3o na lista ao lado para ver os detalhes"}
                    </div>
                  )}
                </div>
              </ResizablePanel>
            </ResizablePanelGroup>
          ) : (
            <div className="mx-auto h-full w-full max-w-[24rem] space-y-3 overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+11rem)] pr-0 scrollbar-none md:max-w-none md:pb-4 md:pr-2">
              {loading && (
                <>
                  {[1, 2, 3].map((i) => (
                    <Card key={i} className="shadow-[var(--shadow-soft)] border-border/50">
                      <CardContent
                        className={
                          isMobile
                            ? "flex items-center gap-3 p-3"
                            : "flex items-center gap-4 p-4"
                        }
                      >
                        <div
                          className={
                            isMobile
                              ? "h-10 w-10 rounded-full bg-muted flex items-center justify-center flex-shrink-0"
                              : "h-12 w-12 rounded-full bg-muted flex items-center justify-center flex-shrink-0"
                          }
                        >
                          <Skeleton className={isMobile ? "h-5 w-5 rounded-full" : "h-6 w-6 rounded-full"} />
                        </div>
                        <div className="flex-1 min-w-0 space-y-2">
                          <Skeleton className="h-4 w-1/3" />
                          <Skeleton className="h-3 w-2/3" />
                          {!isMobile && <Skeleton className="h-3 w-1/2" />}
                        </div>
                        <div className="flex gap-2">
                          <Skeleton className={isMobile ? "h-8 w-8 rounded-md" : "h-9 w-9 rounded-md"} />
                          <Skeleton className={isMobile ? "h-8 w-8 rounded-md" : "h-9 w-9 rounded-md"} />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </>
              )}

              {!loading &&
                filteredReunioes.map((reuniao) => (
                  <MobileMeetingCard
                    key={reuniao.id}
                    reuniao={reuniao}
                    isSelected={selectedIds.includes(reuniao.id)}
                    isExpanded={expandedMeetingId === reuniao.id}
                    selectionMode={selectionMode}
                    formatDateMobile={formatDateMobile}
                    ageGroupLabels={AGE_GROUP_LABELS}
                    ageGroupColors={AGE_GROUP_COLORS}
                    onEdit={(id) => navigate(`/reunioes/${id}`)}
                    onDelete={handleDeleteReuniao}
                    onViewDetails={(id) => navigate(`/reunioes/visualizar/${id}`)}
                    onEnterSelection={(id) => {
                      if (!isMobile) return;
                      setSelectionMode(true);
                      setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
                      setExpandedMeetingId(null);
                    }}
                    onToggleSelected={(id) => {
                      setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
                    }}
                    onOpen={(id) => {
                      if (!isMobile) {
                        const found = filteredReunioes.find((r) => r.id === id);
                        if (found) setSelectedReuniao(found);
                        return;
                      }
                      setExpandedMeetingId((prev) => (prev === id ? null : id));
                    }}
                  />
                ))}

              {!loading && filteredReunioes.length === 0 && (
                <div className="text-center py-12">
                  <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">{"Nenhuma reuni\u00e3o encontrada com os filtros selecionados"}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
            {deleteReuniaoDialog}
      {bulkDeleteDialog}
    </div>
  );
};

export default Reunioes;

