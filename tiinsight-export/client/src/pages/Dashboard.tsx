import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  BarChart3,
  CalendarDays,
  Clock,
  Database,
  Grid3x3,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  RefreshCw,
  Radar,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Table2,
  Timer,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { BrandWordmark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatDateTime, nf } from "@/lib/format";
import type { DashboardData } from "@/lib/types";
import Clients from "@/features/Clients";
import Attention from "@/features/Attention";
import Daily from "@/features/Daily";
import DailyRange from "@/features/DailyRange";
import Heatmap from "@/features/Heatmap";
import Hours from "@/features/Hours";
import Overview from "@/features/Overview";
import PeakRange from "@/features/PeakRange";
import Risk from "@/features/Risk";
import SettingsPanel from "@/features/SettingsPanel";
import Stats from "@/features/Stats";
import Tickets from "@/features/Tickets";
import Top20 from "@/features/Top20";

const TABS = [
  { key: "overview", label: "Visão geral", icon: LayoutDashboard, desc: "Indicadores gerais e volume mensal" },
  { key: "hours", label: "Horários de pico", icon: Clock, desc: "Ranking das faixas horárias em cada mês" },
  { key: "peak-range", label: "Pico por período", icon: SlidersHorizontal, desc: "Escolha as datas e veja o pico do intervalo" },
  { key: "daily", label: "Volume diário", icon: CalendarDays, desc: "Série dia a dia e comportamento por dia da semana" },
  { key: "daily-range", label: "Relatório por dia", icon: CalendarDays, desc: "Volume e horário de pico separados por data" },
  { key: "heatmap", label: "Dia x horário", icon: Grid3x3, desc: "Mapa de calor de chamados e clientes únicos" },
  { key: "clients", label: "Ranking de clientes", icon: Users, desc: "Quem mais chama, participação e último contato" },
  { key: "attention", label: "Atenção aos clientes", icon: ShieldAlert, desc: "Prioridades e ações para reduzir o suporte" },
  { key: "risk", label: "Análise de risco", icon: Radar, desc: "Riscos operacionais e prioridades de mitigação" },
  { key: "top20", label: "Top 20", icon: Trophy, desc: "Os 20 clientes que mais chamaram em cada período" },
  { key: "stats", label: "Tempos e espera", icon: Timer, desc: "Atendimento e espera por departamento, atendente e tipo" },
  { key: "tickets", label: "Chamados", icon: Table2, desc: "Base detalhada com filtros e exportação" },
  { key: "settings", label: "Configurações", icon: Settings, desc: "Planilha, senha e clientes excluídos" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function isValidTab(value: string): value is TabKey {
  return TABS.some(tab => tab.key === value);
}

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { user, loading, logout } = useAuth();
  const utils = trpc.useUtils();

  const [tab, setTab] = useState<TabKey>(() => {
    const hash = window.location.hash.replace("#", "");
    return isValidTab(hash) ? hash : "overview";
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) setLocation("/");
  }, [loading, user, setLocation]);

  useEffect(() => {
    window.location.hash = tab;
  }, [tab]);

  // Links diretos (ex.: /painel#chamados) trocam a aba sem recarregar a página.
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace("#", "");
      if (isValidTab(hash)) setTab(hash);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const dashboardQuery = trpc.analytics.dashboard.useQuery(undefined, {
    enabled: Boolean(user),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const metaQuery = trpc.meta.info.useQuery(undefined, {
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const activeTab = useMemo(() => TABS.find(item => item.key === tab) ?? TABS[0], [tab]);

  const refreshMutation = trpc.analytics.refresh.useMutation();

  const refresh = async () => {
    // Descarta o cache de 60s do servidor antes de recarregar os gráficos.
    await refreshMutation.mutateAsync();
    await Promise.all([utils.analytics.dashboard.invalidate(), utils.meta.info.invalidate()]);
  };

  const handleLogout = async () => {
    await logout();
    setLocation("/");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
      </div>
    );
  }

  if (!user) return null;

  const data = dashboardQuery.data;
  const isDemo = metaQuery.data?.latestImport?.source === "demo";

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-border/70 bg-[#0a0811]/95 backdrop-blur transition-transform duration-300 lg:static lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center justify-between px-5 py-5">
          <BrandWordmark />
          <button
            type="button"
            className="rounded-md p-1 text-muted-foreground lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {TABS.map(item => {
            const Icon = item.icon;
            const active = item.key === tab;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  setMobileOpen(false);
                }}
                className={cn(
                  "group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition",
                  active
                    ? "bg-gradient-to-r from-violet-600/25 to-transparent text-white ring-1 ring-violet-500/30"
                    : "text-muted-foreground hover:bg-white/5 hover:text-white"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-violet-300" : "text-muted-foreground group-hover:text-violet-300"
                  )}
                />
                <span className="truncate" title={item.label}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-border/70 p-3">
          <div className="flex items-center gap-3 rounded-lg bg-white/[0.03] px-3 py-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-600/25 text-xs font-semibold uppercase text-violet-200 ring-1 ring-violet-500/30">
              {user.username.slice(0, 2)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-white">{user.username}</p>
              <p className="text-[11px] text-muted-foreground">Administrador</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-md p-1.5 text-muted-foreground transition hover:bg-white/5 hover:text-white"
              title="Sair"
              aria-label="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Conteúdo */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-border/70 bg-[#06050a]/85 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-md p-1.5 text-muted-foreground lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-semibold tracking-tight text-white sm:text-lg">
                {activeTab.label}
              </h1>
              <p className="truncate text-xs text-muted-foreground">{activeTab.desc}</p>
            </div>
            <div className="flex items-center gap-2">
              {metaQuery.data?.latestImport && (
                <span className="hidden items-center gap-1.5 rounded-full border border-border/70 bg-white/[0.03] px-3 py-1 text-[11px] text-muted-foreground md:inline-flex">
                  <Database className="h-3 w-3 text-violet-400" />
                  {nf(dashboardQuery.data?.summary.total ?? 0)} chamados
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={refresh}
                disabled={dashboardQuery.isFetching}
                className="border-border/80 bg-white/[0.02]"
                title="Atualizar dados"
              >
                <RefreshCw className={cn("h-4 w-4", dashboardQuery.isFetching && "animate-spin")} />
                <span className="ml-2 hidden sm:inline">Atualizar</span>
              </Button>
              <Button
                size="sm"
                onClick={() => setTab("settings")}
                className="bg-gradient-to-r from-violet-600 to-purple-700 hover:from-violet-500 hover:to-purple-600"
              >
                <BarChart3 className="mr-2 h-4 w-4" />
                <span className="hidden sm:inline">Importar planilha</span>
                <span className="sm:hidden">Importar</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="flex-1 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
          {isDemo && (
            <div className="flex flex-col gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-sm text-violet-100 sm:flex-row sm:items-center sm:justify-between">
              <span>
                Você está vendo a <strong>base de demonstração</strong> (13 meses de chamados
                fictícios). Importe sua planilha para substituir pelos dados reais.
              </span>
              <Button size="sm" variant="secondary" onClick={() => setTab("settings")}>
                Importar agora
              </Button>
            </div>
          )}

          {tab === "settings" ? (
            /* Configurações ficam acessíveis mesmo com a base vazia. */
            <SettingsPanel summary={data?.summary} />
          ) : dashboardQuery.isLoading ? (
            <LoadingState />
          ) : dashboardQuery.isError ? (
            <ErrorState message={dashboardQuery.error.message} onRetry={() => dashboardQuery.refetch()} />
          ) : !data || data.summary.total === 0 ? (
            <EmptyState onImport={() => setTab("settings")} />
          ) : (
            <TabContent
              tab={tab}
              data={data}
              meta={metaQuery.data}
              onGoToSettings={() => setTab("settings")}
            />
          )}

          {data && data.summary.total > 0 && (
            <footer className="flex flex-col gap-1 border-t border-border/50 pt-4 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <span>
                Base analisada: {nf(data.summary.total)} chamados · {nf(data.summary.clientes)} clientes
                únicos · {nf(data.summary.removidos)} registros excluídos
              </span>
              <span>
                {data.summary.primeiroChamado && data.summary.ultimoChamado
                  ? `${formatDateTime(data.summary.primeiroChamado)} até ${formatDateTime(data.summary.ultimoChamado)}`
                  : ""}
              </span>
            </footer>
          )}
        </main>
      </div>
    </div>
  );
}

function TabContent({
  tab,
  data,
  meta,
  onGoToSettings,
}: {
  tab: TabKey;
  data: DashboardData;
  meta?: { departments: string[]; tipos: string[] };
  onGoToSettings: () => void;
}) {
  switch (tab) {
    case "hours":
      return <Hours data={data} />;
    case "peak-range":
      return <PeakRange data={data} />;
    case "daily":
      return <Daily data={data} />;
    case "daily-range":
      return <DailyRange data={data} />;
    case "heatmap":
      return <Heatmap data={data} />;
    case "clients":
      return <Clients data={data} onGoToSettings={onGoToSettings} />;
    case "attention":
      return <Attention />;
    case "risk":
      return <Risk />;
    case "top20":
      return <Top20 data={data} />;
    case "stats":
      return <Stats data={data} />;
    case "tickets":
      return <Tickets departments={meta?.departments ?? []} tipos={meta?.tipos ?? []} />;
    case "settings":
      return <SettingsPanel summary={data.summary} />;
    default:
      return <Overview data={data} />;
  }
}

function LoadingState() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="panel h-[104px] animate-pulse bg-white/[0.02]" />
        ))}
      </div>
      <div className="panel h-[340px] animate-pulse bg-white/[0.02]" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel h-[280px] animate-pulse bg-white/[0.02]" />
        <div className="panel h-[280px] animate-pulse bg-white/[0.02]" />
      </div>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="panel flex flex-col items-center gap-3 px-6 py-16 text-center">
      <p className="text-sm text-red-200">Não foi possível carregar os dados: {message}</p>
      <Button variant="outline" onClick={onRetry}>
        Tentar novamente
      </Button>
    </div>
  );
}

function EmptyState({ onImport }: { onImport: () => void }) {
  return (
    <div className="panel flex flex-col items-center gap-3 px-6 py-20 text-center">
      <div className="rounded-2xl bg-violet-600/15 p-4 ring-1 ring-violet-500/30">
        <Database className="h-8 w-8 text-violet-300" />
      </div>
      <h2 className="text-lg font-semibold text-white">Nenhum chamado na base</h2>
      <p className="max-w-md text-sm text-muted-foreground">
        Importe a planilha de histórico de chamados (.xlsx, .xls ou .csv) para começar a gerar os
        relatórios.
      </p>
      <Button onClick={onImport}>Importar planilha</Button>
    </div>
  );
}
