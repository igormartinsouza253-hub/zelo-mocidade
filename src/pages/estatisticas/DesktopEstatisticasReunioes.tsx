import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Activity, ArrowUpRight, Award, BarChart3, BookOpen, CalendarDays, Heart, TrendingUp, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from "recharts";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { endOfMonth, format } from "date-fns";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import { resumoFrequencia } from "@/lib/frequencia";
import { resolveHslFromCssVar } from "@/lib/resolve-color";
import { useActiveGroup } from "@/hooks/useActiveGroup";
import {
  filtrarPorPeriodo,
  PERIODO_LABEL,
  PERIODO_PADRAO,
  type PeriodoFrequencia,
} from "@/lib/frequencia";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";

interface Stats {
  mediaPorFaixa: { faixa: string; media: number; total: number; percentual: number }[];
  mediaTotal: number;
  mediaPorMes: { mes: string; media: number }[];
}

interface MainChartData {
  data: string;
  [key: string]: number | string;
}


interface PrayerStats {
  totalOracoes: number;
  mediaPorReuniao: number;
  reunioesComPalavra: number;
}

export default function EstatisticasReunioes({ __forceMobile, __forceDesktop }: { __forceMobile?: boolean; __forceDesktop?: boolean } = {}) {
  const FAIXA_COLORS: Record<string, string> = {
    "Crianças": resolveHslFromCssVar("--faixa-criancas", "51 100% 50%"),
    "Meninos": resolveHslFromCssVar("--faixa-meninos", "138 62% 38%"),
    "Moços": resolveHslFromCssVar("--faixa-mocos", "207 64% 47%"),
    "Meninas": resolveHslFromCssVar("--faixa-meninas", "292 100% 32%"),
    "Moças": resolveHslFromCssVar("--faixa-mocas", "335 100% 42%"),
    "Visitas": resolveHslFromCssVar("--faixa-visitas", "33 100% 45%"),
    "Recitativos Individuais": resolveHslFromCssVar("--faixa-recitativos", "210 5% 44%"),
  };

  const navigate = useNavigate();
  const detectedMobile = useIsMobile();
  const isMobile = __forceMobile ? true : __forceDesktop ? false : detectedMobile;
  const { setConfig } = usePageHeader();
  const { activeGroupId } = useActiveGroup();
  const [stats, setStats] = useState<Stats>({
    mediaPorFaixa: [],
    mediaTotal: 0,
    mediaPorMes: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [recentMeetings, setRecentMeetings] = useState<any[]>([]);
  const [mainChartData, setMainChartData] = useState<MainChartData[]>([]);
  const [allFaixas, setAllFaixas] = useState<string[]>([]);
  const [availableDates, setAvailableDates] = useState<{ year: string; month: string }[]>([]);
  const [prayerStats, setPrayerStats] = useState<PrayerStats>({
    totalOracoes: 0,
    mediaPorReuniao: 0,
    reunioesComPalavra: 0,
  });
  const [recentWords, setRecentWords] = useState<{
    id: string;
    data: string;
    tema: string | null;
    palavra_referencia: string;
  }[]>([]);
  const [topPrayerMembers, setTopPrayerMembers] = useState<{
    id: string;
    nome: string;
    total: number;
  }[]>([]);
  
  // Filtros
  const [visibleCategories, setVisibleCategories] = useState<Record<string, boolean>>({});
  const [startPeriod, setStartPeriod] = useState<string>("");
  const [endPeriod, setEndPeriod] = useState<string>("");
  const [avgStartPeriod, setAvgStartPeriod] = useState<string>("");
  const [avgEndPeriod, setAvgEndPeriod] = useState<string>("");
  const [periodoRapido, setPeriodoRapido] = useState<PeriodoFrequencia>(PERIODO_PADRAO);
  const [desktopCarouselApi, setDesktopCarouselApi] = useState<CarouselApi | null>(null);
  const [desktopCarouselIndex, setDesktopCarouselIndex] = useState(0);

  useEffect(() => {
    setConfig({
      title: "Estatísticas",
      icon: BarChart3,
      showBackButton: true,
      backTo: "/",
    });

    setIsLoading(true);
    void Promise.all([
      loadStats(),
      loadRecentMeetings(),
      loadMainChartData(),
      loadPrayerAndWordStats(),
    ]).finally(() => setIsLoading(false));
  }, [activeGroupId]);

  useEffect(() => {
    return () => setConfig(null);
  }, [setConfig]);

  useEffect(() => {
    if (avgStartPeriod && avgEndPeriod) {
      loadStats(avgStartPeriod, avgEndPeriod);
    }
  }, [activeGroupId, avgStartPeriod, avgEndPeriod]);

  // Etapa 2: o período rápido (1m/3m/todo) dirige as contas, como no Dashboard.
  useEffect(() => {
    if (!activeGroupId) return;
    void loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroupId, periodoRapido]);

  useEffect(() => {
    applyFilters();
  }, [visibleCategories, startPeriod, endPeriod]);

  useEffect(() => {
    if (availableDates.length > 0 && !avgStartPeriod && !avgEndPeriod) {
      const dates = Array.from(new Set(availableDates.map(d => `${d.year}-${d.month}`)));
      setAvgStartPeriod(dates[0]);
      setAvgEndPeriod(dates[dates.length - 1]);
    }
  }, [availableDates]);

  useEffect(() => {
    if (!desktopCarouselApi) return;

    const updateIndex = () => setDesktopCarouselIndex(desktopCarouselApi.selectedScrollSnap());
    updateIndex();
    desktopCarouselApi.on("select", updateIndex);
    desktopCarouselApi.on("reInit", updateIndex);

    return () => {
      desktopCarouselApi.off("select", updateIndex);
      desktopCarouselApi.off("reInit", updateIndex);
    };
  }, [desktopCarouselApi]);

  const loadRecentMeetings = async () => {
    if (!activeGroupId) {
      setRecentMeetings([]);
      return;
    }

    const { data: reunioes } = await supabase
      .from("reunioes")
      .select("id, data, tema, numero_visitas")
      .eq("group_id", activeGroupId)
      .order("data", { ascending: false })
      .limit(5);

    const meetingsData = await Promise.all(
      (reunioes || []).map(async (meeting) => {
        const { data: presencas } = await supabase
          .from("presencas")
          .select("id")
          .eq("group_id", activeGroupId)
          .eq("reuniao_id", meeting.id);

        return {
          ...meeting,
          totalParticipantes: (presencas?.length || 0) + (meeting.numero_visitas || 0),
        };
      })
    );

    setRecentMeetings(meetingsData);
  };

  const loadPrayerAndWordStats = async () => {
    if (!activeGroupId) {
      setPrayerStats({ totalOracoes: 0, mediaPorReuniao: 0, reunioesComPalavra: 0 });
      setRecentWords([]);
      setTopPrayerMembers([]);
      return;
    }

    try {
      const { data: reunioes } = await supabase
        .from("reunioes")
        .select("id, data, tema, palavra_referencia")
        .eq("group_id", activeGroupId)
        .order("data", { ascending: false })
        .limit(5000);

      if (!reunioes || reunioes.length === 0) {
        setPrayerStats({ totalOracoes: 0, mediaPorReuniao: 0, reunioesComPalavra: 0 });
        setRecentWords([]);
        setTopPrayerMembers([]);
        return;
      }

      const { data: presencasOracao } = await supabase
        .from("presencas")
        .select("membro_id, membro_nome")
        .eq("group_id", activeGroupId)
        .eq("orou", true)
        .limit(5000);

      const prayerCountMap: Record<string, { nome: string; total: number }> = {};
      (presencasOracao || []).forEach((presenca) => {
        const key = presenca.membro_id || `nome:${(presenca.membro_nome || "não identificado").toLowerCase()}`;
        if (!prayerCountMap[key]) {
          prayerCountMap[key] = {
            nome: presenca.membro_nome || "Membro",
            total: 0,
          };
        }
        prayerCountMap[key].total += 1;
      });

      const reunioesComPalavra = reunioes.filter((r) => Boolean(r.palavra_referencia)).length;
      const palavrasRecentes = reunioes
        .filter((r) => Boolean(r.palavra_referencia))
        .slice(0, 5)
        .map((r) => ({
          id: r.id,
          data: r.data,
          tema: r.tema ?? null,
          palavra_referencia: r.palavra_referencia as string,
        }));

      const totalOracoes = presencasOracao?.length || 0;
      const mediaPorReuniao = reunioes.length ? Math.round(totalOracoes / reunioes.length) : 0;

      const top = Object.entries(prayerCountMap)
        .sort((a, b) => b[1].total - a[1].total)
        .slice(0, 5)
        .map(([id, info]) => ({ id, nome: info.nome, total: info.total }));

      setPrayerStats({ totalOracoes, mediaPorReuniao, reunioesComPalavra });
      setRecentWords(palavrasRecentes);
      setTopPrayerMembers(top);
    } catch (error) {
      console.error("Erro ao carregar estatísticas de orações e palavras:", error);
    }
  };

  const loadStats = async (filterStart?: string, filterEnd?: string) => {
    if (!activeGroupId) {
      setStats({ mediaPorFaixa: [], mediaTotal: 0, mediaPorMes: [] });
      return;
    }

    try {
      // Get all meetings
      let query = supabase
        .from("reunioes")
        .select("id, data, numero_visitas, recitativos_individuais, membros_presentes, membros_ativos_no_registro")
        .eq("group_id", activeGroupId)
        .order("data", { ascending: false });

      // Apply filters if provided
      if (filterStart && filterEnd) {
        const startDate = `${filterStart}-01`;
        const [year, month] = filterEnd.split('-');
        const endDate = format(endOfMonth(new Date(parseInt(year), parseInt(month) - 1)), 'yyyy-MM-dd');
        query = query.gte("data", startDate).lte("data", endDate);
      }

      const { data: reunioesRaw } = await query;
      // Etapa 2: o período rápido estreita a lista antes das contas.
      const reunioes = filtrarPorPeriodo(reunioesRaw ?? [], periodoRapido);

      if (!reunioes || reunioes.length === 0) {
        setStats({
          mediaPorFaixa: [],
          mediaTotal: 0,
          mediaPorMes: [],
        });
        return;
      }

      // Get all attendance records
      const { data: todasPresencas } = await supabase
        .from("presencas")
        .select("membro_id, reuniao_id")
        .eq("group_id", activeGroupId);

      // Get all members
      const { data: membros } = await supabase
        .from("membros")
        .select("id, faixa_etaria")
        .eq("group_id", activeGroupId);

      // Calculate total members by age group
      const totalMembrosPorFaixa: Record<string, number> = {};
      membros?.forEach(membro => {
        totalMembrosPorFaixa[membro.faixa_etaria] = (totalMembrosPorFaixa[membro.faixa_etaria] || 0) + 1;
      });

      // Calculate average attendance by age group
      const faixasCount: Record<string, { total: number; count: number }> = {};
      
      for (const reuniao of reunioes) {
        const presencasReuniao = todasPresencas?.filter(p => p.reuniao_id === reuniao.id) || [];
        const membrosIds = presencasReuniao.map(p => p.membro_id);
        const membrosPresentes = membros?.filter(m => membrosIds.includes(m.id)) || [];

        membrosPresentes.forEach(membro => {
          if (!faixasCount[membro.faixa_etaria]) {
            faixasCount[membro.faixa_etaria] = { total: 0, count: 0 };
          }
          faixasCount[membro.faixa_etaria].total += 1;
        });
      }

      const mediaPorFaixa = Object.entries(faixasCount).map(([faixa, data]) => {
        const media = data.total / reunioes.length;
        const totalMembros = totalMembrosPorFaixa[faixa] || 1;
        const percentual = (media / totalMembros) * 100;
        
        return {
          faixa,
          media: Math.round(media),
          total: totalMembros,
          percentual,
        };
      });

      // Calculate overall average
      // Etapa 2: média pela fórmula única. O período já veio no filtro da consulta.
      const resumo = resumoFrequencia(reunioes as any[], "1y");
      const mediaTotal = resumo.mediaMembros ?? 0;

      // Calculate monthly averages
      const monthlyData: Record<string, { total: number; count: number }> = {};
      
      for (const reuniao of reunioes) {
        const monthKey = reuniao.data.substring(0, 7); // YYYY-MM
        const presencasReuniao = todasPresencas?.filter(p => p.reuniao_id === reuniao.id) || [];
        
        if (!monthlyData[monthKey]) {
          monthlyData[monthKey] = { total: 0, count: 0 };
        }
        
        monthlyData[monthKey].total += presencasReuniao.length + (reuniao.numero_visitas || 0);
        monthlyData[monthKey].count += 1;
      }

      const mediaPorMes = Object.entries(monthlyData)
        .map(([mes, data]) => ({
          mes: formatMonth(mes),
          media: Math.round(data.total / data.count),
        }))
        .reverse()
        .slice(0, 12); // Last 12 months

      setStats({
        mediaPorFaixa,
        mediaTotal,
        mediaPorMes,
      });
    } catch (error) {
      console.error("Erro ao carregar estatísticas:", error);
    }
  };

  const formatMonth = (monthString: string) => {
    const [year, month] = monthString.split('-');
    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 
                        'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    return `${monthNames[parseInt(month) - 1]}/${year.substring(2)}`;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString + 'T00:00:00');
    return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: 'short' });
  };

  const loadMainChartData = async () => {
    if (!activeGroupId) {
      setMainChartData([]);
      setAllFaixas([]);
      setAvailableDates([]);
      return;
    }

    try {
      // Get all meetings
      const { data: reunioes } = await supabase
        .from("reunioes")
        .select("id, data, numero_visitas, recitativos_individuais")
        .eq("group_id", activeGroupId)
        .order("data", { ascending: true });

      if (!reunioes || reunioes.length === 0) return;

      // Get all attendance records
      const { data: todasPresencas } = await supabase
        .from("presencas")
        .select("membro_id, reuniao_id")
        .eq("group_id", activeGroupId);

      // Get all members
      const { data: membros } = await supabase
        .from("membros")
        .select("id, faixa_etaria")
        .eq("group_id", activeGroupId);

      // Get unique faixas
      const faixasSet = new Set<string>();
      membros?.forEach(m => faixasSet.add(m.faixa_etaria));
      const faixas = Array.from(faixasSet);
      setAllFaixas(faixas);

      // Initialize visible categories
      const initialVisible: Record<string, boolean> = {};
      faixas.forEach(f => initialVisible[f] = true);
      initialVisible["Visitas"] = true;
      initialVisible["Recitativos Individuais"] = true;
      setVisibleCategories(initialVisible);

      // Build chart data
      const chartData: MainChartData[] = reunioes.map(reuniao => {
        const presencasReuniao = todasPresencas?.filter(p => p.reuniao_id === reuniao.id) || [];
        const membrosIds = presencasReuniao.map(p => p.membro_id);
        const membrosPresentes = membros?.filter(m => membrosIds.includes(m.id)) || [];

        const dataPoint: MainChartData = {
          data: formatDate(reuniao.data),
          fullDate: reuniao.data,
        };

        // Count by faixa
        faixas.forEach(faixa => {
          dataPoint[faixa] = membrosPresentes.filter(m => m.faixa_etaria === faixa).length;
        });

        dataPoint["Visitas"] = reuniao.numero_visitas || 0;
        dataPoint["Recitativos Individuais"] = reuniao.recitativos_individuais || 0;

        return dataPoint;
      });

      setMainChartData(chartData);

      // Extract available dates
      const dates = reunioes.map(r => {
        const [year, month] = r.data.split('-');
        return { year, month };
      });
      setAvailableDates(dates);

      // Set default period to all
      if (reunioes.length > 0) {
        setStartPeriod(reunioes[0].data.substring(0, 7));
        setEndPeriod(reunioes[reunioes.length - 1].data.substring(0, 7));
      }
    } catch (error) {
      console.error("Erro ao carregar dados do gráfico principal:", error);
    }
  };

  const applyFilters = () => {
    // Filter will be applied in the rendering by checking visibleCategories
    // and filtering chartData by date range
  };

  const getFilteredChartData = () => {
    if (!mainChartData.length) return [];

    return mainChartData.filter(d => {
      const fullDate = d.fullDate as string;
      const dateKey = fullDate.substring(0, 7);
      return dateKey >= startPeriod && dateKey <= endPeriod;
    });
  };

  const toggleCategory = (category: string) => {
    setVisibleCategories(prev => ({
      ...prev,
      [category]: !prev[category]
    }));
  };

  const getVisibleCategories = () => {
    return [...allFaixas, "Visitas", "Recitativos Individuais"].filter(
      cat => visibleCategories[cat]
    );
  };

  const dashboardChartData = getFilteredChartData();
  // Keep six stable slots so a period with only a few meetings does not
  // stretch each column across the whole chart. Empty slots stay blank.
  const dashboardChartSlots: MainChartData[] = Array.from({ length: 6 }, (_, index) => (
    dashboardChartData[index] || { data: "" }
  ));
  const dashboardMeetingCount = dashboardChartData.length || mainChartData.length;
  const dashboardVisits = (dashboardChartData.length ? dashboardChartData : mainChartData)
    .reduce((sum, item) => sum + (Number(item.Visitas) || 0), 0);
  const dashboardRecitativos = (dashboardChartData.length ? dashboardChartData : mainChartData)
    .reduce((sum, item) => sum + (Number(item["Recitativos Individuais"]) || 0), 0);
  const dashboardRate = stats.mediaPorFaixa.length
    ? Math.round(stats.mediaPorFaixa.reduce((sum, item) => sum + item.percentual, 0) / stats.mediaPorFaixa.length)
    : 0;
  const dashboardTopFaixa = stats.mediaPorFaixa.length
    ? stats.mediaPorFaixa.reduce((top, item) => item.percentual > top.percentual ? item : top)
    : null;
  const dashboardLowFaixa = stats.mediaPorFaixa.length
    ? stats.mediaPorFaixa.reduce((low, item) => item.percentual < low.percentual ? item : low)
    : null;

  if (!isMobile) {
    return (
      <div className="h-full min-h-0 w-full overflow-hidden bg-background p-3 md:p-4">
        <div className="grid h-full min-h-0 grid-rows-[auto_auto_minmax(0,1fr)] gap-3">
          <section className="flex min-h-[4.25rem] items-center justify-between gap-4 rounded-[20px] border border-border/60 bg-card/90 px-5 py-3 shadow-none">
            <div className="min-w-0">
              <h1 className="truncate text-xl font-extrabold text-foreground">Estatísticas e insights</h1>
              <p className="truncate text-xs text-muted-foreground">Acompanhe participação, reuniões e evolução do grupo em um só lugar.</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Select value={startPeriod} onValueChange={setStartPeriod}>
                <SelectTrigger className="h-9 w-[6.75rem] rounded-xl bg-background/70 text-xs">
                  <SelectValue placeholder="Início" />
                </SelectTrigger>
                <SelectContent>
                  {Array.from(new Set(availableDates.map(d => `${d.year}-${d.month}`))).map(date => (
                    <SelectItem key={date} value={date}>{formatMonth(date)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-xs text-muted-foreground">até</span>
              <Select value={endPeriod} onValueChange={setEndPeriod}>
                <SelectTrigger className="h-9 w-[6.75rem] rounded-xl bg-background/70 text-xs">
                  <SelectValue placeholder="Fim" />
                </SelectTrigger>
                <SelectContent>
                  {Array.from(new Set(availableDates.map(d => `${d.year}-${d.month}`))).map(date => (
                    <SelectItem key={date} value={date}>{formatMonth(date)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </section>

          <Card className="h-[4.75rem] min-h-0 rounded-[18px] border-border/60 bg-card/90 shadow-none">
            <CardContent className="grid h-full grid-cols-4 p-0">
              {[
                { label: "Reuniões no período", value: dashboardMeetingCount, helper: "encontros registrados", icon: CalendarDays, tone: "bg-secondary" },
                { label: "Média por reunião", value: stats.mediaTotal, helper: "membros em média", icon: Users, tone: "bg-primary/15" },
                { label: "Presença média", value: `${dashboardRate}%`, helper: dashboardTopFaixa ? `${dashboardTopFaixa.faixa} lidera` : "sem dados por faixa", icon: Activity, tone: "bg-emerald-500/15" },
                { label: "Orações registradas", value: prayerStats.totalOracoes, helper: `${prayerStats.mediaPorReuniao} por reunião`, icon: Heart, tone: "bg-rose-500/15" },
              ].map((metric, index) => {
                const Icon = metric.icon;
                return (
                  <div key={metric.label} className={`flex min-w-0 items-center justify-between gap-3 px-4 py-2 ${index ? "border-l border-border/50" : ""}`}>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-muted-foreground">{metric.label}</p>
                      <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">{metric.value}</p>
                      <p className="truncate text-[10px] text-muted-foreground">{metric.helper}</p>
                    </div>
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${metric.tone}`}>
                      <Icon className="h-4 w-4 text-foreground" />
                    </span>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="rounded-[18px] border-border/60 bg-card/90 shadow-none">
            <CardContent className="grid grid-cols-4 gap-3 p-3">
              <div>
                <p className="text-[10px] font-medium text-muted-foreground">Visitas no período</p>
                <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">{dashboardVisits}</p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-muted-foreground">Visitas por reunião</p>
                <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
                  {dashboardMeetingCount ? Math.round(dashboardVisits / dashboardMeetingCount) : 0}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-muted-foreground">Recitativos no período</p>
                <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">{dashboardRecitativos}</p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-muted-foreground">Recitativos por reunião</p>
                <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
                  {dashboardMeetingCount ? Math.round(dashboardRecitativos / dashboardMeetingCount) : 0}
                </p>
              </div>
            </CardContent>
          </Card>
          <p className="text-[10px] text-muted-foreground">
            Visitas e recitativos não entram na % nem na média de membros.
          </p>

          <section className="grid min-h-0 grid-cols-[minmax(0,1.75fr)_minmax(21rem,0.85fr)] gap-3 max-[1180px]:grid-cols-[minmax(0,1.45fr)_minmax(20rem,0.95fr)]">
            <Card className="flex min-h-0 flex-col overflow-hidden rounded-[20px] border-border/60 bg-card/90 shadow-none">
              <CardHeader className="flex-none px-4 pb-2 pt-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                      <BarChart3 className="h-4 w-4 text-primary" />
                      Participação por reunião
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-muted-foreground">Presença, visitas e recitativos ao longo do período selecionado.</p>
                  </div>
                  <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-foreground">{dashboardMeetingCount} encontros</span>
                </div>
                <div className="mt-2 flex max-w-full gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  {[...allFaixas, "Visitas", "Recitativos Individuais"].map((category) => {
                    const active = visibleCategories[category];
                    return (
                      <button
                        key={category}
                        type="button"
                        onClick={() => toggleCategory(category)}
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-medium transition-colors ${active ? "border-primary/40 bg-secondary text-foreground" : "border-border/50 bg-background/40 text-muted-foreground line-through"}`}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>
              </CardHeader>
              <CardContent className="min-h-0 flex-1 px-3 pb-3 pt-0">
                <div className="h-full min-h-0 rounded-2xl border border-border/35 bg-background/45 p-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dashboardChartSlots} barCategoryGap="26%" margin={{ top: 12, right: 12, left: -8, bottom: 4 }}>
                      <CartesianGrid vertical={false} stroke="hsl(var(--border))" opacity={0.3} />
                      <XAxis dataKey="data" interval={0} stroke="hsl(var(--muted-foreground))" tickLine={false} axisLine={false} tickMargin={10} style={{ fontSize: "11px" }} />
                      <YAxis stroke="hsl(var(--muted-foreground))" tickLine={false} axisLine={false} width={34} style={{ fontSize: "11px" }} />
                      <Tooltip
                        cursor={{ fill: "hsl(var(--secondary) / 0.35)" }}
                        contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: "0.8rem", color: "hsl(var(--popover-foreground))" }}
                      />
                      {getVisibleCategories().map((category, index, array) => (
                        <Bar key={category} dataKey={category} stackId="presence" barSize={46} maxBarSize={46} fill={FAIXA_COLORS[category] || "hsl(var(--primary))"} name={category} radius={index === array.length - 1 ? [7, 7, 0, 0] : [0, 0, 0, 0]} />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Carousel
              setApi={setDesktopCarouselApi}
              opts={{ align: "start", loop: false }}
              className="h-full min-h-0 overflow-hidden rounded-[20px] [&>div]:h-full"
              aria-label="Painéis complementares de estatísticas"
            >
              <CarouselContent className="ml-0 h-full">
                <CarouselItem className="h-full pl-0">
                  <Card className="flex h-full min-h-0 flex-col overflow-hidden rounded-[20px] border-border/60 bg-card/90 shadow-none">
                    <CardHeader className="flex-none px-4 pb-3 pt-3 pr-24">
                      <CardTitle className="flex items-center gap-2 text-lg font-semibold"><Award className="h-4 w-4 text-primary" />Insights rápidos</CardTitle>
                      <p className="text-xs text-muted-foreground">Leituras automáticas dos dados atuais.</p>
                    </CardHeader>
                    <CardContent className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-10 pt-0 scrollbar-none">
                      <div className="rounded-2xl bg-secondary/75 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-muted-foreground">Faixa com melhor presença</span>
                          <ArrowUpRight className="h-4 w-4 text-primary" />
                        </div>
                        <p className="mt-2 text-2xl font-semibold text-foreground">{dashboardTopFaixa?.faixa || "Sem dados"}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{dashboardTopFaixa ? `${dashboardTopFaixa.percentual.toFixed(0)}% de presença média` : "Registre reuniões para gerar insights."}</p>
                      </div>

                      <div className="rounded-2xl border border-border/60 bg-background/50 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-muted-foreground">Ponto de atenção</span>
                          <Activity className="h-4 w-4 text-primary" />
                        </div>
                        <p className="mt-2 text-xl font-semibold text-foreground">{dashboardLowFaixa?.faixa || "Aguardando dados"}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{dashboardLowFaixa ? `${dashboardLowFaixa.percentual.toFixed(0)}% de presença média no período` : "Não há faixa suficiente para comparar."}</p>
                      </div>

                      <div className="mt-auto grid grid-cols-2 gap-3">
                        <div className="rounded-2xl border border-border/60 bg-background/50 p-3">
                          <p className="text-xs text-muted-foreground">Visitas</p>
                          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{dashboardVisits}</p>
                        </div>
                        <div className="rounded-2xl border border-border/60 bg-background/50 p-3">
                          <p className="text-xs text-muted-foreground">Recitativos</p>
                          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{dashboardRecitativos}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </CarouselItem>

                <CarouselItem className="h-full pl-0">
                  <Card className="flex h-full min-h-0 flex-col overflow-hidden rounded-[20px] border-border/60 bg-card/90 shadow-none">
                    <CardHeader className="flex-none px-4 pb-3 pt-3 pr-24">
                      <CardTitle className="flex items-center gap-2 text-lg font-semibold"><BookOpen className="h-4 w-4 text-primary" />Orações e palavras</CardTitle>
                      <p className="text-xs text-muted-foreground">Participação ativa e temas recentes.</p>
                    </CardHeader>
                    <CardContent className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-10 pt-0">
                      <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-border/60 bg-background/50 p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-[11px] font-medium text-muted-foreground">Quem mais orou</p>
                          <Heart className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-h-0 space-y-1.5 overflow-y-auto scrollbar-none">
                          {topPrayerMembers.slice(0, 4).map((member, index) => (
                            <div key={member.id} className="flex items-center justify-between gap-2 rounded-xl bg-secondary/65 px-3 py-2">
                              <span className="min-w-0 truncate text-xs font-medium text-foreground"><span className="mr-1.5 text-primary">{index + 1}.</span>{member.nome}</span>
                              <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">{member.total}</span>
                            </div>
                          ))}
                          {!topPrayerMembers.length ? <p className="py-4 text-center text-xs text-muted-foreground">Nenhuma oração vinculada a membro.</p> : null}
                        </div>
                      </section>

                      <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-border/60 bg-background/50 p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-[11px] font-medium text-muted-foreground">Palavras recentes</p>
                          <BookOpen className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-h-0 space-y-1.5 overflow-y-auto scrollbar-none">
                          {recentWords.slice(0, 4).map((item) => (
                            <button key={item.id} type="button" onClick={() => navigate(`/reunioes/visualizar/${item.id}`)} className="w-full rounded-xl bg-secondary/65 px-3 py-2 text-left transition-colors hover:bg-secondary">
                              <span className="block truncate text-xs font-medium text-foreground">{item.palavra_referencia}</span>
                              <span className="block truncate text-[10px] text-muted-foreground">{formatDate(item.data)}{item.tema ? ` · ${item.tema}` : ""}</span>
                            </button>
                          ))}
                          {!recentWords.length ? <p className="py-4 text-center text-xs text-muted-foreground">Nenhuma palavra registrada.</p> : null}
                        </div>
                      </section>
                    </CardContent>
                  </Card>
                </CarouselItem>

                <CarouselItem className="h-full pl-0">
                  <Card className="flex h-full min-h-0 flex-col overflow-hidden rounded-[20px] border-border/60 bg-card/90 shadow-none">
                    <CardHeader className="flex-none px-4 pb-3 pt-3 pr-24">
                      <div className="flex items-center justify-between gap-3">
                        <CardTitle className="flex items-center gap-2 text-lg font-semibold"><Users className="h-4 w-4 text-primary" />Presença por faixa etária</CardTitle>
                        <Select value={periodoRapido} onValueChange={(v) => setPeriodoRapido(v as PeriodoFrequencia)}>
                          <SelectTrigger className="h-8 w-32 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1m">{PERIODO_LABEL["1m"]}</SelectItem>
                            <SelectItem value="3m">{PERIODO_LABEL["3m"]}</SelectItem>
                            <SelectItem value="1y">{PERIODO_LABEL["1y"]}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <p className="text-xs text-muted-foreground">Média de presentes comparada ao total cadastrado. Período: {PERIODO_LABEL[periodoRapido]}.</p>
                    </CardHeader>
                    <CardContent className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 pt-0 scrollbar-none">
                      {stats.mediaPorFaixa.length ? (
                        <div className="space-y-3">
                          {stats.mediaPorFaixa.map((item) => {
                            const color = FAIXA_COLORS[item.faixa] || "hsl(var(--primary))";
                            const percent = Math.max(0, Math.min(100, item.percentual));
                            return (
                              <div key={item.faixa} className="rounded-2xl border border-border/55 bg-background/50 p-3">
                                <div className="mb-2 flex items-center justify-between gap-3">
                                  <div className="flex min-w-0 items-center gap-2">
                                    <span className="h-4 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                    <span className="truncate text-sm font-medium text-foreground">{item.faixa}</span>
                                  </div>
                                  <span className="text-sm font-semibold tabular-nums text-foreground">{percent.toFixed(0)}%</span>
                                </div>
                                <div className="h-2.5 overflow-hidden rounded-full bg-muted/45">
                                  <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${percent}%`, backgroundColor: color }} />
                                </div>
                                <p className="mt-2 text-right text-[11px] text-muted-foreground">{item.media} presentes em média · {item.total} cadastrados</p>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-border/60 px-5 text-center text-sm text-muted-foreground">
                          Sem dados de presença por faixa.
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </CarouselItem>
              </CarouselContent>

              <CarouselPrevious className="left-auto right-12 top-4 z-20 h-8 w-8 translate-y-0 border-border/60 bg-background/75" />
              <CarouselNext className="right-3 top-4 z-20 h-8 w-8 translate-y-0 border-border/60 bg-background/75" />

              <span className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-1.5 backdrop-blur">
                {[0, 1, 2].map((index) => (
                  <button
                    key={index}
                    type="button"
                    aria-label={`Mostrar painel ${index + 1}`}
                    aria-current={desktopCarouselIndex === index ? "true" : undefined}
                    onClick={() => desktopCarouselApi?.scrollTo(index)}
                    className={`h-1.5 rounded-full transition-all ${desktopCarouselIndex === index ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/35 hover:bg-muted-foreground/60"}`}
                  />
                ))}
              </span>
            </Carousel>
          </section>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="h-full w-full bg-background overflow-hidden p-4">
        <div className="grid gap-3 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-40 w-full rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-background overflow-hidden">
      <div className="flex flex-col h-full px-3 py-3 md:px-4 md:py-4 gap-4 md:gap-6 overflow-hidden">
        <p className="text-xs md:text-sm text-muted-foreground">
          Análise e métricas de participação, orações e palavras
        </p>

        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin space-y-4 md:space-y-6 pr-1 md:pr-2 pb-16 md:pb-4">
          {/* Gráfico Principal */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                Detalhamento de Participação por Reunião
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Distribuição de participantes por faixa etária em cada reunião
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Filtros */}
              <div className="space-y-4 p-3 md:p-4 bg-muted/30 rounded-lg">
                <div>
                  <h4 className="text-xs md:text-sm font-semibold mb-3">Categorias Visíveis</h4>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
                    {allFaixas.map(faixa => (
                      <div key={faixa} className="flex items-center space-x-2">
                        <Checkbox
                          id={`filter-${faixa}`}
                          checked={visibleCategories[faixa]}
                          onCheckedChange={() => toggleCategory(faixa)}
                        />
                        <label
                          htmlFor={`filter-${faixa}`}
                          className="text-xs md:text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                        >
                          {faixa}
                        </label>
                      </div>
                    ))}
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="filter-visitas"
                        checked={visibleCategories["Visitas"]}
                        onCheckedChange={() => toggleCategory("Visitas")}
                      />
                      <label
                        htmlFor="filter-visitas"
                        className="text-xs md:text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                      >
                        Visitas
                      </label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="filter-recitativos"
                        checked={visibleCategories["Recitativos Individuais"]}
                        onCheckedChange={() => toggleCategory("Recitativos Individuais")}
                      />
                      <label
                        htmlFor="filter-recitativos"
                        className="text-xs md:text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                      >
                        Recitativos Individuais
                      </label>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                  <div>
                    <label className="text-xs md:text-sm font-semibold mb-2 block">Período Inicial</label>
                    <Select value={startPeriod} onValueChange={setStartPeriod}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o início" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from(new Set(availableDates.map(d => `${d.year}-${d.month}`))).map(date => (
                          <SelectItem key={date} value={date}>
                            {formatMonth(date)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs md:text-sm font-semibold mb-2 block">Período Final</label>
                    <Select value={endPeriod} onValueChange={setEndPeriod}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o fim" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from(new Set(availableDates.map(d => `${d.year}-${d.month}`))).map(date => (
                          <SelectItem key={date} value={date}>
                            {formatMonth(date)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Gráfico */}
              <ResponsiveContainer width="100%" height={isMobile ? 260 : 420}>
                <BarChart data={getFilteredChartData()}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                  <XAxis 
                    dataKey="data" 
                    stroke="hsl(var(--muted-foreground))"
                    style={{ fontSize: '11px' }}
                    angle={-45}
                    textAnchor="end"
                    height={60}
                  />
                  <YAxis 
                    stroke="hsl(var(--muted-foreground))"
                    style={{ fontSize: '11px' }}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: "hsl(var(--card))", 
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "var(--radius)",
                    }}
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const total = payload.reduce((sum, entry) => sum + (Number(entry.value) || 0), 0);
                        return (
                          <div className="bg-card border border-border rounded-lg p-3 shadow-lg">
                            <p className="font-semibold mb-2">{payload[0].payload.data}</p>
                            <p className="text-sm font-medium mb-1">Total: {total}</p>
                            <div className="space-y-1">
                              {payload.map((entry, index) => (
                                <div key={index} className="flex items-center justify-between gap-3 text-sm">
                                  <span className="flex items-center gap-2">
                                    <span 
                                      className="w-3 h-3 rounded-sm" 
                                      style={{ backgroundColor: entry.color }}
                                    />
                                    {entry.name}
                                  </span>
                                  <span className="font-medium">
                                    {entry.value} ({total > 0 ? ((Number(entry.value) / total) * 100).toFixed(1) : 0}%)
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Legend 
                    wrapperStyle={{ fontSize: '11px' }}
                    iconType="circle"
                  />
                  {getVisibleCategories().map((category, index, array) => {
                    const isLast = index === array.length - 1;
                    return (
                      <Bar 
                        key={category}
                        dataKey={category} 
                        stackId="a" 
                        fill={FAIXA_COLORS[category] || resolveHslFromCssVar("--muted", "220 13% 95%")} 
                        name={category}
                        radius={isLast ? [8, 8, 0, 0] : [0, 0, 0, 0]}
                      />
                    );
                  })}
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Últimas Reuniões */}
          <Card>
            <CardHeader className="pb-2 md:pb-3">
              <CardTitle className="flex items-center gap-2 text-sm md:text-base">
                <BarChart3 className="h-5 w-5" />
                Últimas 5 Reuniões
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 md:space-y-3">
                {recentMeetings.map((meeting) => (
                  <div
                    key={meeting.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-muted/30 cursor-pointer hover:bg-muted/50 transition-colors"
                    onClick={() => navigate(`/reunioes/visualizar/${meeting.id}`)}
                  >
                    <div>
                      <p className="text-sm font-semibold">{formatDate(meeting.data)}</p>
                      <p className="text-xs md:text-sm text-muted-foreground">{meeting.tema || "Sem tema"}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-base md:text-lg font-medium text-primary">{meeting.totalParticipantes}</p>
                      <p className="text-[11px] md:text-xs text-muted-foreground">participantes</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Principais Estatísticas */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
            {/* Média Total */}
            <Card className="bg-primary/5">
              <CardHeader className="pb-2 md:pb-3">
                <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Média Total
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl md:text-4xl font-bold text-primary">{stats.mediaTotal}</div>
                <p className="text-[11px] md:text-xs text-muted-foreground mt-1">membros por reunião</p>
              </CardContent>
            </Card>

            {/* Mais e menos frequentes */}
            {stats.mediaPorFaixa.length > 0 && (
              <>
                <Card className="bg-green-500/5">
                  <CardHeader className="pb-2 md:pb-3">
                    <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground">
                      Mais Frequentes
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl md:text-3xl font-bold text-green-600">
                      {stats.mediaPorFaixa.reduce((max, curr) => (curr.percentual || 0) > (max.percentual || 0) ? curr : max).faixa}
                    </div>
                    <p className="text-[11px] md:text-xs text-muted-foreground mt-1">
                      {(stats.mediaPorFaixa.reduce((max, curr) => (curr.percentual || 0) > (max.percentual || 0) ? curr : max).percentual || 0).toFixed(1)}% média
                    </p>
                  </CardContent>
                </Card>

                <Card className="bg-amber-500/5">
                  <CardHeader className="pb-2 md:pb-3">
                    <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground">
                      Menos Frequentes
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl md:text-3xl font-bold text-amber-600">
                      {stats.mediaPorFaixa.reduce((min, curr) => (curr.percentual || 0) < (min.percentual || 0) ? curr : min).faixa}
                    </div>
                    <p className="text-[11px] md:text-xs text-muted-foreground mt-1">
                      {(stats.mediaPorFaixa.reduce((min, curr) => (curr.percentual || 0) < (min.percentual || 0) ? curr : min).percentual || 0).toFixed(1)}% média
                    </p>
                  </CardContent>
                </Card>
              </>
            )}
          </div>

          {/* Orações e Palavras */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm md:text-base">
                <TrendingUp className="h-5 w-5" />
                Orações e Palavras
              </CardTitle>
              <p className="text-xs md:text-sm text-muted-foreground">
                Estatísticas de orações registradas e uso de palavras de referência
              </p>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
                {/* Resumo numérico */}
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-muted/40">
                    <p className="text-[11px] md:text-xs text-muted-foreground">Total de orações registradas</p>
                    <p className="text-xl md:text-2xl font-bold">{prayerStats.totalOracoes}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40">
                    <p className="text-[11px] md:text-xs text-muted-foreground">Média de orações por reunião</p>
                    <p className="text-xl md:text-2xl font-bold">{prayerStats.mediaPorReuniao}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40">
                    <p className="text-[11px] md:text-xs text-muted-foreground">Reuniões com palavra registrada</p>
                    <p className="text-xl md:text-2xl font-bold">{prayerStats.reunioesComPalavra}</p>
                  </div>
                </div>

                {/* Últimas palavras */}
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold">Últimas 5 palavras</h4>
                  {recentWords.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhuma palavra registrada ainda.</p>
                  ) : (
                    <div className="space-y-2">
                      {recentWords.map((item) => (
                        <div
                          key={item.id}
                          className="p-3 rounded-lg bg-muted/40 cursor-pointer hover:bg-muted/60 transition-colors"
                          onClick={() => navigate(`/reunioes/visualizar/${item.id}`)}
                        >
                          <p className="text-xs text-muted-foreground mb-1">{formatDate(item.data)}</p>
                          <p className="text-sm font-medium truncate">{item.palavra_referencia}</p>
                          {item.tema && (
                            <p className="text-xs text-muted-foreground mt-0.5 truncate">Tema: {item.tema}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top 5 que mais oram */}
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold">5 membros que mais oram</h4>
                  {topPrayerMembers.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhuma oração vinculada a membros ainda.</p>
                  ) : (
                    <div className="space-y-3">
                      <div className="h-40 md:h-48">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            layout="vertical"
                            data={topPrayerMembers}
                            margin={{ top: 0, right: 16, bottom: 0, left: 40 }}
                          >
                            <XAxis type="number" stroke="hsl(var(--muted-foreground))" hide />
                            <YAxis
                              type="category"
                              dataKey="nome"
                              stroke="hsl(var(--muted-foreground))"
                              width={80}
                              style={{ fontSize: '11px' }}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "hsl(var(--card))",
                                border: "1px solid hsl(var(--border))",
                                borderRadius: "var(--radius)",
                              }}
                            />
                            <Bar
                              dataKey="total"
                              fill="hsl(var(--primary))"
                              radius={[0, 8, 8, 0]}
                              name="Orações"
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <ul className="space-y-1 text-sm">
                        {topPrayerMembers.map((membro, index) => (
                          <li key={membro.id} className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                                {index + 1}
                              </span>
                              <span className="truncate max-w-[140px]">{membro.nome}</span>
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {membro.total} oração{membro.total > 1 && "es"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Média por Faixa Etária */}
          <Card>
            <CardHeader>
              <CardTitle>Média de Participação por Faixa Etária</CardTitle>
              <p className="text-sm text-muted-foreground">
                Número médio de participantes vs total de membros por grupo
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Filtro de Período */}
              <div className="space-y-4 p-4 bg-muted/30 rounded-lg">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-sm font-semibold">Período rápido</label>
                  <Select value={periodoRapido} onValueChange={(v) => setPeriodoRapido(v as PeriodoFrequencia)}>
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1m">{PERIODO_LABEL["1m"]}</SelectItem>
                      <SelectItem value="3m">{PERIODO_LABEL["3m"]}</SelectItem>
                      <SelectItem value="1y">{PERIODO_LABEL["1y"]}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Período: {PERIODO_LABEL[periodoRapido]}.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-semibold mb-2 block">Período Inicial</label>
                    <Select value={avgStartPeriod} onValueChange={setAvgStartPeriod}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o início" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from(new Set(availableDates.map(d => `${d.year}-${d.month}`))).map(date => (
                          <SelectItem key={date} value={date}>
                            {formatMonth(date)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-sm font-semibold mb-2 block">Período Final</label>
                    <Select value={avgEndPeriod} onValueChange={setAvgEndPeriod}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o fim" />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from(new Set(availableDates.map(d => `${d.year}-${d.month}`))).map(date => (
                          <SelectItem key={date} value={date}>
                            {formatMonth(date)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={stats.mediaPorFaixa}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                  <XAxis 
                    dataKey="faixa" 
                    stroke="hsl(var(--muted-foreground))"
                    style={{ fontSize: '12px' }}
                  />
                  <YAxis 
                    stroke="hsl(var(--muted-foreground))"
                    style={{ fontSize: '12px' }}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: "hsl(var(--card))", 
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "var(--radius)",
                    }}
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-card border border-border rounded-lg p-3 shadow-lg">
                            <p className="font-semibold mb-2">{data.faixa}</p>
                            <div className="space-y-1 text-sm">
                              <p>Total de membros: {data.total}</p>
                              <p>Média de presença: {data.media}</p>
                              <p>Taxa de presença: {data.percentual.toFixed(1)}%</p>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  {/* Background bar (total members) with 50% opacity */}
                  <Bar 
                    dataKey="total" 
                    radius={[8, 8, 0, 0]}
                    fill="hsl(var(--primary))"
                    name="Total de Membros"
                    fillOpacity={0.5}
                  >
                    {stats.mediaPorFaixa.map((entry) => (
                      <Cell 
                        key={`cell-total-${entry.faixa}`} 
                        fill={FAIXA_COLORS[entry.faixa] || resolveHslFromCssVar("--primary", "48 30% 34%")}
                        fillOpacity={0.5}
                      />
                    ))}
                  </Bar>
                  {/* Foreground bar (average attendance) */}
                  <Bar 
                    dataKey="media" 
                    radius={[8, 8, 0, 0]}
                    fill="hsl(var(--primary))"
                    name="Média de Presença"
                  >
                    {stats.mediaPorFaixa.map((entry) => (
                      <Cell
                        key={`cell-media-${entry.faixa}`}
                        fill={FAIXA_COLORS[entry.faixa] || resolveHslFromCssVar("--primary", "48 30% 34%")}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Média Mensal */}
          <Card>
            <CardHeader>
              <CardTitle>Média de Participação Mensal</CardTitle>
              <p className="text-sm text-muted-foreground">
                Evolução da média de participantes por mês (últimos 12 meses)
              </p>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={stats.mediaPorMes}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                  <XAxis 
                    dataKey="mes" 
                    stroke="hsl(var(--muted-foreground))"
                    style={{ fontSize: '12px' }}
                  />
                  <YAxis 
                    stroke="hsl(var(--muted-foreground))"
                    style={{ fontSize: '12px' }}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: "hsl(var(--card))", 
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "var(--radius)",
                    }} 
                  />
                  <Bar dataKey="media" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} name="Média Mensal" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
