import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Panel } from "@/components/Panel";
import { ChartTooltipContent, EmptyRow, TableWrap, Td, Th } from "@/components/TableBits";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadCsv, formatDate, formatMonth, nf, pct } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardData, TopRow } from "@/lib/types";

type Period = "month" | "week" | "day";

const PERIODS: { key: Period; label: string; desc: string }[] = [
  { key: "month", label: "Por mês", desc: "20 clientes que mais chamaram em cada mês" },
  { key: "week", label: "Por semana", desc: "Semanas de segunda a domingo" },
  { key: "day", label: "Por dia", desc: "20 clientes que mais chamaram em cada dia" },
];

function periodLabel(period: Period, value: string): string {
  if (period === "month") return formatMonth(value);
  return formatDate(value);
}

export default function Top20({ data }: { data: DashboardData }) {
  const [period, setPeriod] = useState<Period>("month");

  const source = period === "month" ? data.topMonth : period === "week" ? data.topWeek : data.topDay;

  const periods = useMemo(() => {
    const unique = Array.from(new Set(source.map(row => row.periodo)));
    return unique.sort().reverse();
  }, [source]);

  const [selected, setSelected] = useState<string>("");
  const activePeriod = selected && periods.includes(selected) ? selected : periods[0] ?? "";

  const rows: TopRow[] = useMemo(
    () => source.filter(row => row.periodo === activePeriod).slice(0, 20),
    [source, activePeriod]
  );

  const chartRows = rows.slice(0, 10).map(row => ({
    nome: row.nome.length > 22 ? `${row.nome.slice(0, 20)}…` : row.nome,
    total: row.total,
  }));

  const exportCsv = () =>
    downloadCsv(
      `top20-${period}.csv`,
      ["Posição", "Cliente", "Telefone", "Atendimentos", "% do período"],
      rows.map((row, index) => [
        index + 1,
        row.nome,
        row.telefone,
        row.total,
        pct(row.percentual, 2),
      ])
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-border/80 bg-black/30 p-0.5 text-xs">
          {PERIODS.map(option => (
            <button
              key={option.key}
              type="button"
              onClick={() => {
                setPeriod(option.key);
                setSelected("");
              }}
              className={cn(
                "rounded-md px-3 py-1.5 transition",
                period === option.key ? "bg-violet-600 text-white" : "text-muted-foreground hover:text-white"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">
          {PERIODS.find(option => option.key === period)?.desc}
        </span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel
          title={`Top 20 · ${activePeriod ? periodLabel(period, activePeriod) : "—"}`}
          description="Clientes ordenados por volume de atendimentos no período"
          actions={
            <div className="flex items-center gap-2">
              <Select value={activePeriod} onValueChange={setSelected}>
                <SelectTrigger className="h-8 w-[150px] bg-black/30 text-xs">
                  <SelectValue placeholder="Período" />
                </SelectTrigger>
                <SelectContent className="max-h-[320px]">
                  {periods.map(value => (
                    <SelectItem key={value} value={value}>
                      {periodLabel(period, value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button
                type="button"
                onClick={exportCsv}
                className="rounded-md border border-border/80 px-2.5 py-1 text-[11px] text-muted-foreground transition hover:text-white"
              >
                CSV
              </button>
            </div>
          }
          bodyClassName="px-0 py-0"
        >
          <TableWrap className="rounded-none border-0">
            <thead>
              <tr>
                <Th align="center">#</Th>
                <Th>Cliente</Th>
                <Th>Telefone</Th>
                <Th align="right">Atendimentos</Th>
                <Th align="right">% do período</Th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <EmptyRow colSpan={5} message="Sem dados para o período selecionado." />
              ) : (
                rows.map((row, index) => (
                  <tr key={`${row.periodo}-${row.clientKey}`} className="transition hover:bg-white/[0.03]">
                    <Td align="center" className="mono text-muted-foreground">{index + 1}</Td>
                    <Td className="max-w-[240px] truncate font-medium text-white">{row.nome}</Td>
                    <Td className="mono text-muted-foreground">{row.telefone || "—"}</Td>
                    <Td align="right" className="mono text-violet-200">{nf(row.total)}</Td>
                    <Td align="right" className="mono text-muted-foreground">{pct(row.percentual)}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </TableWrap>
        </Panel>

        <Panel title="Concentração do período" description="Top 10 clientes do recorte selecionado">
          <div className="h-[420px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartRows} layout="vertical" margin={{ top: 0, right: 28, left: 8, bottom: 0 }}>
                <CartesianGrid stroke="rgba(167,139,250,0.1)" horizontal={false} />
                <XAxis type="number" tick={{ fill: "#a09ab8", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="nome"
                  tick={{ fill: "#d8cff0", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={140}
                />
                <Tooltip content={<ChartTooltipContent formatter={value => nf(Number(value))} />} />
                <Bar dataKey="total" name="Atendimentos" radius={[0, 5, 5, 0]} barSize={13}>
                  {chartRows.map((row, index) => (
                    <Cell key={row.nome} fill={index < 3 ? "#e879f9" : "#8b5cf6"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
    </div>
  );
}
