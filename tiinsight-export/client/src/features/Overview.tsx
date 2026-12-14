import { useMemo } from "react";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ComposedChart,
  Bar,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CalendarClock, Clock4, Flame, MessageSquare, Timer, TrendingUp, UserCheck, Users } from "lucide-react";
import { KpiCard, Panel } from "@/components/Panel";
import { ChartTooltipContent, Td, Th, TableWrap } from "@/components/TableBits";
import { downloadCsv, duration, formatDate, humanDuration, nf, nfDecimal, pct, WEEKDAY_SHORT } from "@/lib/format";
import type { DashboardData } from "@/lib/types";

export default function Overview({ data }: { data: DashboardData }) {
  const { summary, monthly, daily, weekday } = data;

  const insights = useMemo(() => {
    const peakDay = daily.reduce(
      (best, row) => (row.total > best.total ? row : best),
      daily[0] ?? { dia: "", total: 0, clientes: 0 }
    );
    const peakMonth = monthly.reduce(
      (best, row) => (row.total > best.total ? row : best),
      monthly[0] ?? { periodo: "", rotulo: "", total: 0, clientes: 0 }
    );
    const busiestWeekday = weekday.reduce(
      (best, row) => (row.mediaChamados > best.mediaChamados ? row : best),
      weekday[0]
    );
    const mediaDiaria = summary.dias ? summary.total / summary.dias : 0;
    return { peakDay, peakMonth, busiestWeekday, mediaDiaria };
  }, [daily, monthly, weekday, summary]);

  const chartData = monthly.map(row => ({
    mes: row.rotulo,
    total: row.total,
    clientes: row.clientes,
    tempo: row.tempoMedio ? row.tempoMedio / 60 : 0,
  }));

  const dailyChart = daily.slice(-60).map(row => ({
    dia: formatDate(row.dia).slice(0, 5),
    total: row.total,
  }));

  const mediaMensal = monthly.length ? summary.total / monthly.length : 0;

  const exportMonthly = () =>
    downloadCsv(
      "volume-mensal.csv",
      ["Mês", "Ano-Mês", "Atendimentos", "Receptivos", "Ativos", "Clientes únicos", "Tempo médio"],
      [
        ...monthly.map(row => [
          row.rotulo,
          row.periodo,
          row.total,
          row.receptivos,
          row.ativos,
          row.clientes,
          duration(row.tempoMedio),
        ]),
        ["Total", "", summary.total, summary.receptivos, summary.ativos, summary.clientes, duration(summary.tempoMedioAtendimento)],
      ]
    );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Atendimentos"
          value={nf(summary.total)}
          hint={`${nf(summary.dias)} dias analisados`}
          icon={<MessageSquare className="h-4 w-4" />}
        />
        <KpiCard
          label="Clientes únicos"
          value={nf(summary.clientes)}
          hint={`${nfDecimal(summary.total / Math.max(1, summary.clientes))} chamados por cliente`}
          icon={<Users className="h-4 w-4" />}
          accent="fuchsia"
        />
        <KpiCard
          label="Receptivos"
          value={nf(summary.receptivos)}
          hint={pct((summary.receptivos / Math.max(1, summary.total)) * 100)}
          icon={<UserCheck className="h-4 w-4" />}
          accent="indigo"
        />
        <KpiCard
          label="Ativos"
          value={nf(summary.ativos)}
          hint={pct((summary.ativos / Math.max(1, summary.total)) * 100)}
          icon={<TrendingUp className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiCard
          label="Tempo médio"
          value={duration(summary.tempoMedioAtendimento)}
          hint="de atendimento por chamado"
          icon={<Timer className="h-4 w-4" />}
          accent="violet"
        />
        <KpiCard
          label="Espera média"
          value={duration(summary.esperaMedia)}
          hint={`1ª espera: ${duration(summary.espera1Media)}`}
          icon={<Clock4 className="h-4 w-4" />}
          accent="amber"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <InsightCard
          icon={<Flame className="h-4 w-4" />}
          title="Pico diário"
          value={`${nf(insights.peakDay.total)} chamados`}
          hint={`em ${formatDate(insights.peakDay.dia)} · ${nf(insights.peakDay.clientes)} clientes únicos`}
        />
        <InsightCard
          icon={<CalendarClock className="h-4 w-4" />}
          title="Dia mais movimentado"
          value={insights.busiestWeekday?.diaSemana ?? "—"}
          hint={`média de ${nfDecimal(insights.busiestWeekday?.mediaChamados ?? 0)} chamados e ${nfDecimal(insights.busiestWeekday?.mediaClientes ?? 0)} clientes por dia`}
        />
        <InsightCard
          icon={<TrendingUp className="h-4 w-4" />}
          title="Mês de maior volume"
          value={insights.peakMonth.rotulo || "—"}
          hint={`${nf(insights.peakMonth.total)} chamados · ${nf(insights.peakMonth.clientes)} clientes únicos`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Panel
          title="Volume mensal"
          description="Atendimentos e clientes únicos por mês"
          actions={
            <button
              type="button"
              onClick={exportMonthly}
              className="rounded-md border border-border/80 px-2.5 py-1 text-[11px] text-muted-foreground transition hover:text-white"
            >
              Exportar CSV
            </button>
          }
        >
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="barTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a855f7" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#6d28d9" stopOpacity={0.45} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(167,139,250,0.12)" vertical={false} />
                <XAxis
                  dataKey="mes"
                  tick={{ fill: "#a09ab8", fontSize: 11 }}
                  axisLine={{ stroke: "rgba(167,139,250,0.2)" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#a09ab8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  content={<ChartTooltipContent formatter={value => nf(Number(value))} />}
                  cursor={{ fill: "rgba(167,139,250,0.08)" }}
                />
                <Bar dataKey="total" name="Atendimentos" fill="url(#barTotal)" radius={[6, 6, 0, 0]} maxBarSize={38} />
                <Line
                  type="monotone"
                  dataKey="clientes"
                  name="Clientes únicos"
                  stroke="#e9d5ff"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: "#e9d5ff" }}
                  activeDot={{ r: 4 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Últimos 60 dias" description="Chamados por dia na base atual">
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyChart} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                <defs>
                  <linearGradient id="areaDaily" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(167,139,250,0.12)" vertical={false} />
                <XAxis
                  dataKey="dia"
                  tick={{ fill: "#a09ab8", fontSize: 10 }}
                  axisLine={{ stroke: "rgba(167,139,250,0.2)" }}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={24}
                />
                <YAxis tick={{ fill: "#a09ab8", fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip content={<ChartTooltipContent formatter={value => nf(Number(value))} />} />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Chamados"
                  stroke="#c084fc"
                  strokeWidth={2}
                  fill="url(#areaDaily)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel
        title="Tabela mensal"
        description={`Média de ${nfDecimal(mediaMensal)} chamados por mês`}
        bodyClassName="px-0 py-0"
      >
        <TableWrap className="rounded-none border-0">
          <thead>
            <tr>
              <Th>Mês</Th>
              <Th>Ano-Mês</Th>
              <Th align="right">Atendimentos</Th>
              <Th align="right">Receptivos</Th>
              <Th align="right">Ativos</Th>
              <Th align="right">Clientes únicos</Th>
              <Th align="right">Tempo médio</Th>
            </tr>
          </thead>
          <tbody>
            {monthly.map(row => (
              <tr key={row.periodo} className="transition hover:bg-white/[0.03]">
                <Td className="font-medium text-white">{row.rotulo}</Td>
                <Td className="mono text-muted-foreground">{row.periodo}</Td>
                <Td align="right" className="mono">{nf(row.total)}</Td>
                <Td align="right" className="mono text-violet-200">{nf(row.receptivos)}</Td>
                <Td align="right" className="mono text-fuchsia-200">{nf(row.ativos)}</Td>
                <Td align="right" className="mono">{nf(row.clientes)}</Td>
                <Td align="right" className="mono text-muted-foreground">{humanDuration(row.tempoMedio)}</Td>
              </tr>
            ))}
            <tr className="bg-white/[0.04]">
              <Td className="font-semibold text-white">Total / média</Td>
              <Td className="text-muted-foreground">{monthly.length} meses</Td>
              <Td align="right" className="mono font-semibold text-white">{nf(summary.total)}</Td>
              <Td align="right" className="mono font-semibold text-violet-200">{nf(summary.receptivos)}</Td>
              <Td align="right" className="mono font-semibold text-fuchsia-200">{nf(summary.ativos)}</Td>
              <Td align="right" className="mono text-white">{nf(summary.clientes)}</Td>
              <Td align="right" className="mono text-white">{humanDuration(summary.tempoMedioAtendimento)}</Td>
            </tr>
          </tbody>
        </TableWrap>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Dias da semana" description="Média de chamados por dia">
          <div className="space-y-2.5">
            {weekday.map(row => {
              const max = Math.max(...weekday.map(item => item.mediaChamados), 1);
              return (
                <div key={row.dow} className="flex items-center gap-3">
                  <span className="w-9 text-[11px] uppercase tracking-wider text-muted-foreground">
                    {WEEKDAY_SHORT[row.dow]}
                  </span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-400"
                      style={{ width: `${(row.mediaChamados / max) * 100}%` }}
                    />
                  </div>
                  <span className="mono w-12 text-right text-xs text-white">
                    {nfDecimal(row.mediaChamados)}
                  </span>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="Qualidade da base" description="Indicadores derivados da planilha">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Metric label="Chamados com transferência" value={nf(summary.comTransferencia)} hint={pct((summary.comTransferencia / Math.max(1, summary.total)) * 100)} />
            <Metric label="Maior espera registrada" value={duration(summary.faixaMaiorEspera)} hint="pico individual" />
            <Metric label="Registros excluídos" value={nf(summary.removidos)} hint={`${nf(summary.clientesRemovidos)} clientes a menos`} />
            <Metric label="Meses na base" value={nf(summary.meses)} hint={`${nf(summary.dias)} dias com chamados`} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

function InsightCard({
  icon,
  title,
  value,
  hint,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="panel flex items-start gap-3 p-4">
      <span className="rounded-lg bg-violet-500/15 p-2 text-violet-300 ring-1 ring-violet-500/25">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{title}</p>
        <p className="mt-0.5 truncate text-sm font-semibold text-white">{value}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-border/60 bg-black/25 px-3 py-3">
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mono mt-1 text-lg font-semibold text-white">{value}</p>
      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}
