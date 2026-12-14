import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Flame } from "lucide-react";
import { Panel } from "@/components/Panel";
import { ChartTooltipContent, TableWrap, Td, Th } from "@/components/TableBits";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadCsv, hourLabel, nf, pct } from "@/lib/format";
import type { DashboardData, HourRankingRow } from "@/lib/types";

export default function Hours({ data }: { data: DashboardData }) {
  const months = useMemo(() => data.monthly.map(row => row.periodo), [data.monthly]);
  const [periodoSelecionado, setPeriodo] = useState<string>("");
  // Se o mês escolhido deixar de existir (nova planilha), volta para o mais recente.
  const periodo =
    periodoSelecionado && (periodoSelecionado === "todos" || months.includes(periodoSelecionado))
      ? periodoSelecionado
      : months[months.length - 1] ?? "todos";

  const rows: HourRankingRow[] = useMemo(() => {
    if (periodo !== "todos") {
      return data.hourlyByMonth.filter(row => row.periodo === periodo);
    }
    const byHour = new Map<number, { total: number; receptivos: number; ativos: number }>();
    for (const row of data.hourlyByMonth) {
      const acc = byHour.get(row.hora) ?? { total: 0, receptivos: 0, ativos: 0 };
      acc.total += row.total;
      acc.receptivos += row.receptivos;
      acc.ativos += row.ativos;
      byHour.set(row.hora, acc);
    }
    const total = Array.from(byHour.values()).reduce((acc, item) => acc + item.total, 0);
    return Array.from(byHour.entries())
      .map(([hora, acc]) => ({
        periodo: "todos",
        hora,
        faixa: hourLabel(hora),
        total: acc.total,
        clientes: 0,
        receptivos: acc.receptivos,
        ativos: acc.ativos,
        ranking: 0,
        percentual: total ? (acc.total / total) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total)
      .map((row, index) => ({ ...row, ranking: index + 1 }));
  }, [data.hourlyByMonth, periodo]);

  const periodLabel =
    periodo === "todos" ? "Todos os meses" : data.monthly.find(row => row.periodo === periodo)?.rotulo ?? periodo;

  const chartRows = rows.slice(0, 10).map(row => ({ ...row, horaCurta: row.faixa.replace("h às ", "–").replace("h", "") }));

  const peaksByMonth = useMemo(
    () =>
      data.monthly.map(month => {
        const list = data.hourlyByMonth.filter(row => row.periodo === month.periodo);
        const first = list[0];
        const second = list[1];
        return { month, first, second };
      }),
    [data.hourlyByMonth, data.monthly]
  );

  const exportCsv = () =>
    downloadCsv(
      `horarios-${periodo}.csv`,
      ["Mês", "Ano-Mês", "Ranking", "Faixa de horário", "Chamados", "Clientes únicos", "% do mês", "Receptivos", "Ativos"],
      rows.map(row => [
        periodo === "todos" ? "Todos" : data.monthly.find(m => m.periodo === row.periodo)?.rotulo ?? row.periodo,
        row.periodo,
        row.ranking,
        row.faixa,
        row.total,
        periodo === "todos" ? "" : row.clientes,
        pct(row.percentual, 2),
        row.receptivos,
        row.ativos,
      ])
    );

  return (
    <div className="space-y-5">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel
          title={`Top 10 faixas · ${periodLabel}`}
          description="Volume de chamados por faixa de uma hora"
        >
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartRows} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
                <CartesianGrid stroke="rgba(167,139,250,0.12)" horizontal={false} />
                <XAxis type="number" tick={{ fill: "#a09ab8", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="faixa"
                  tick={{ fill: "#c4b5fd", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={92}
                />
                <Tooltip
                  content={<ChartTooltipContent formatter={value => nf(Number(value))} />}
                  cursor={{ fill: "rgba(167,139,250,0.08)" }}
                />
                <Bar dataKey="total" name="Chamados" radius={[0, 6, 6, 0]} barSize={18}>
                  {chartRows.map((row, index) => (
                    <Cell key={row.hora} fill={index === 0 ? "#f0abfc" : index < 3 ? "#c084fc" : "#7c3aed"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Como ler este ranking" description="Padrão de pico da operação">
          <div className="space-y-4 text-sm text-muted-foreground">
            <div className="rounded-xl border border-border/60 bg-black/25 p-4">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Faixa líder</p>
              <p className="mono mt-1 text-2xl font-semibold text-white">{rows[0]?.faixa ?? "—"}</p>
              <p className="mt-1 text-xs">
                {nf(rows[0]?.total ?? 0)} chamados · {pct(rows[0]?.percentual ?? 0)} do período
              </p>
            </div>
            <p>
              O ranking compara as 24 faixas de uma hora dentro do período selecionado. Faixas com
              volume zero ficam fora do gráfico, mas aparecem na tabela completa.
            </p>
            <div className="flex items-center gap-2 rounded-lg border border-violet-500/25 bg-violet-500/10 px-3 py-2 text-xs text-violet-100">
              <Flame className="h-4 w-4" />
              Concentre reforço de equipe nas três primeiras faixas da tabela.
            </div>
          </div>
        </Panel>
      </div>

      <Panel
        title="Ranking completo de horários"
        description="Ordenado do horário de maior volume para o menor"
        actions={
          <div className="flex items-center gap-2">
            <Select value={periodo} onValueChange={setPeriodo}>
              <SelectTrigger className="h-8 w-[150px] bg-black/30 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os meses</SelectItem>
                {[...data.monthly].reverse().map(month => (
                  <SelectItem key={month.periodo} value={month.periodo}>
                    {month.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <button
              type="button"
              onClick={exportCsv}
              className="rounded-md border border-border/80 px-2.5 py-1 text-[11px] text-muted-foreground transition hover:text-white"
            >
              Exportar CSV
            </button>
          </div>
        }
        bodyClassName="px-0 py-0"
      >
        <div className="max-h-[520px] overflow-y-auto">
          <TableWrap className="rounded-none border-0">
            <thead>
              <tr>
                <Th align="center">#</Th>
                <Th>Faixa de horário</Th>
                <Th align="right">Chamados</Th>
                <Th align="right">Clientes únicos</Th>
                <Th align="right">% do período</Th>
                <Th align="right">Receptivos</Th>
                <Th align="right">Ativos</Th>
                <Th>Participação</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={`${row.periodo}-${row.hora}`} className="transition hover:bg-white/[0.03]">
                  <Td align="center" className="mono text-muted-foreground">{row.ranking}</Td>
                  <Td className="font-medium text-white">{row.faixa}</Td>
                  <Td align="right" className="mono">{nf(row.total)}</Td>
                  <Td align="right" className="mono text-muted-foreground">
                    {periodo === "todos" ? "—" : nf(row.clientes)}
                  </Td>
                  <Td align="right" className="mono text-violet-200">{pct(row.percentual)}</Td>
                  <Td align="right" className="mono">{nf(row.receptivos)}</Td>
                  <Td align="right" className="mono">{nf(row.ativos)}</Td>
                  <Td className="w-[160px]">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-400"
                        style={{ width: `${Math.min(100, row.percentual * 6)}%` }}
                      />
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </div>
      </Panel>

      <Panel title="Pico de cada mês" description="1º e 2º horários de maior volume" bodyClassName="px-0 py-0">
        <TableWrap className="rounded-none border-0">
          <thead>
            <tr>
              <Th>Mês</Th>
              <Th>1º horário</Th>
              <Th align="right">Chamados</Th>
              <Th align="right">% do mês</Th>
              <Th>2º horário</Th>
              <Th align="right">Chamados</Th>
              <Th align="right">% do mês</Th>
            </tr>
          </thead>
          <tbody>
            {peaksByMonth.map(({ month, first, second }) => (
              <tr key={month.periodo} className="transition hover:bg-white/[0.03]">
                <Td className="font-medium text-white">{month.rotulo}</Td>
                <Td className="text-violet-200">{first?.faixa ?? "—"}</Td>
                <Td align="right" className="mono">{nf(first?.total ?? 0)}</Td>
                <Td align="right" className="mono text-muted-foreground">{pct(first?.percentual ?? 0)}</Td>
                <Td className="text-fuchsia-200">{second?.faixa ?? "—"}</Td>
                <Td align="right" className="mono">{nf(second?.total ?? 0)}</Td>
                <Td align="right" className="mono text-muted-foreground">{pct(second?.percentual ?? 0)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Panel>
    </div>
  );
}
