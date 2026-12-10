import { ExpandableWidget } from "@/components/dashboard/ExpandableWidget";
import { AniversariantesWidget, type AniversarianteItem } from "@/components/dashboard/widgets/AniversariantesWidget";
import { FaixaEtariaWidget } from "@/components/dashboard/widgets/FaixaEtariaWidget";
import { NotasWidget } from "@/components/dashboard/widgets/NotasWidget";
import { ReunioesChartWidget } from "@/components/dashboard/widgets/ReunioesChartWidget";
import { TopMembrosWidget } from "@/components/dashboard/widgets/TopMembrosWidget";
import type { DashboardFrequenciaData, DashboardNota, DashboardStats } from "@/hooks/dashboard/useDashboardData";
import { PERIODO_LABEL } from "@/lib/frequencia";

type DesktopDashboardProps = {
  stats: DashboardStats;
  frequenciaData: DashboardFrequenciaData;
  notas: DashboardNota[];
  aniversariantes: AniversarianteItem[];
  onDeleteNota: (id: string) => void;
  showLeastFrequent: boolean;
  onToggleOrder: () => void;
  topPeriod: "1m" | "3m" | "1y";
  onTopPeriodChange: (value: "1m" | "3m" | "1y") => void;
};

export function DesktopDashboard({
  stats,
  frequenciaData,
  notas,
  aniversariantes,
  onDeleteNota,
  showLeastFrequent,
  onToggleOrder,
  topPeriod,
  onTopPeriodChange,
}: DesktopDashboardProps) {
  const dashboardSummary = {
    totalMembros: stats.totalMembros,
    totalReunioes: stats.totalReunioes,
    mediaPresenca: stats.mediaPresenca,
    ultimaReuniao: stats.ultimaReuniao,
    percentualGeral: frequenciaData.percentualGeral,
  };

  const reunioesChart = (size: "md" | "lg" = "lg") => (
    <ExpandableWidget
      title="Gráfico de presença"
      renderExpanded={() => (
        <ReunioesChartWidget
          size="lg"
          reunioesRecentes={frequenciaData.reunioesRecentes}
          dashboardSummary={dashboardSummary}
          periodoLabel={PERIODO_LABEL[topPeriod]}
        />
      )}
    >
      <ReunioesChartWidget
        size={size}
        reunioesRecentes={frequenciaData.reunioesRecentes}
        dashboardSummary={dashboardSummary}
        periodoLabel={PERIODO_LABEL[topPeriod]}
      />
    </ExpandableWidget>
  );
  const faixaEtariaChart = (size: "md" | "lg" = "lg", legendPosition: "side" | "bottom" = "side") => (
    <ExpandableWidget
      title="Distribuição por faixa etária"
      renderExpanded={() => (
        <FaixaEtariaWidget
          size="lg"
          porFaixaEtaria={frequenciaData.porFaixaEtaria}
          legendPosition="side"
          desktopDashboard
        />
      )}
    >
      <FaixaEtariaWidget
        size={size}
        porFaixaEtaria={frequenciaData.porFaixaEtaria}
        legendPosition={legendPosition}
        desktopDashboard
      />
    </ExpandableWidget>
  );

  const topMembros = (size: "md" | "lg" = "lg") => (
    <ExpandableWidget
      title="Mais frequentes"
      renderExpanded={() => (
        <TopMembrosWidget
          size="lg"
          top5Membros={frequenciaData.top5Membros}
          showLeastFrequent={showLeastFrequent}
          onToggleOrder={onToggleOrder}
          period={topPeriod}
          onPeriodChange={onTopPeriodChange}
        />
      )}
    >
      <TopMembrosWidget
        size={size}
        top5Membros={frequenciaData.top5Membros}
        showLeastFrequent={showLeastFrequent}
        onToggleOrder={onToggleOrder}
        period={topPeriod}
        onPeriodChange={onTopPeriodChange}
      />
    </ExpandableWidget>
  );

  const notasWidget = (size: "md" | "lg" = "lg") => (
    <ExpandableWidget
      title="Notas rápidas"
      renderExpanded={() => <NotasWidget size="lg" notas={notas} onDelete={onDeleteNota} desktopDashboard />}
    >
      <NotasWidget size={size} notas={notas} onDelete={onDeleteNota} desktopDashboard />
    </ExpandableWidget>
  );

  const aniversariantesWidget = (size: "md" | "lg" = "lg") => (
    <ExpandableWidget
      title="Aniversariantes"
      expandedContentClassName="h-[min(44vh,330px)] min-h-[290px]"
      renderExpanded={() => <AniversariantesWidget size="lg" aniversariantes={aniversariantes} desktopDashboard />}
    >
      <AniversariantesWidget size={size} aniversariantes={aniversariantes} desktopDashboard />
    </ExpandableWidget>
  );

  return (
    <div className="desktop-dashboard-shell h-full min-h-0 w-full overflow-x-hidden overflow-y-auto bg-background scrollbar-thin">
      <div className="desktop-dashboard-grid-wide hidden h-full min-h-[560px] grid-cols-[minmax(0,2.35fr)_minmax(240px,1fr)] grid-rows-[minmax(0,1.03fr)_minmax(230px,0.97fr)] gap-3 overflow-hidden xl:grid">
        <section className="min-h-0 overflow-hidden">{reunioesChart("lg")}</section>
        <section className="min-h-0 overflow-hidden">{topMembros("lg")}</section>

        <section className="grid min-h-0 grid-cols-[minmax(0,1.65fr)_minmax(0,0.78fr)_minmax(0,1.28fr)] gap-3 overflow-hidden xl:col-span-2">
          <div className="min-h-0 overflow-hidden">{faixaEtariaChart("lg", "side")}</div>
          <div className="min-h-0 overflow-hidden">{notasWidget("md")}</div>
          <div className="min-h-0 overflow-hidden">{aniversariantesWidget("md")}</div>
        </section>
      </div>

      <div className="desktop-dashboard-grid-compact grid h-full min-h-[560px] grid-cols-6 grid-rows-[minmax(0,1.03fr)_minmax(230px,0.97fr)] gap-3 overflow-hidden xl:hidden">
        <div className="col-span-4 min-h-0 overflow-hidden">{reunioesChart("md")}</div>
        <div className="col-span-2 min-h-0 overflow-hidden">{topMembros("md")}</div>
        <section className="col-span-6 grid min-h-0 grid-cols-[minmax(0,1.65fr)_minmax(0,0.78fr)_minmax(0,1.28fr)] gap-3 overflow-hidden">
          <div className="min-h-0 overflow-hidden">{faixaEtariaChart("lg", "side")}</div>
          <div className="min-h-0 overflow-hidden">{notasWidget("md")}</div>
          <div className="min-h-0 overflow-hidden">{aniversariantesWidget("md")}</div>
        </section>
      </div>
    </div>
  );
}
