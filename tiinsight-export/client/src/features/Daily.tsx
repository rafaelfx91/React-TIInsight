import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Search } from "lucide-react";
import { Panel } from "@/components/Panel";
import { ChartTooltipContent, EmptyRow, TableWrap, Td, Th } from "@/components/TableBits";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadCsv, formatDate, nf, nfDecimal, WEEKDAY_FULL, WEEKDAY_SHORT } from "@/lib/format";
import type { DashboardData } from "@/lib/types";

const PAGE_SIZE = 15;

function dowOf(dia: string): number {
  const date = new Date(`${dia}T12:00:00`);
  return Number.isNaN(date.getTime()) ? 0 : date.getDay();
}

export default function Daily({ data }: { data: DashboardData }) {
  const [busca, setBusca] = useState("");
  const [diaSemana, setDiaSemana] = useState("todos");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const term = busca.trim().toLowerCase();
    return data.daily.filter(row => {
      if (diaSemana !== "todos" && dowOf(row.dia) !== Number(diaSemana)) return false;
      if (!term) return true;
      const br = formatDate(row.dia);
      return row.dia.includes(term) || br.includes(term);
    });
  }, [data.daily, busca, diaSemana]);

  const totals = useMemo(
    () =>
      filtered.reduce(
        (acc, row) => ({
          total: acc.total + row.total,
          clientes: acc.clientes + row.clientes,
          receptivos: acc.receptivos + row.receptivos,
          ativos: acc.ativos + row.ativos,
        }),
        { total: 0, clientes: 0, receptivos: 0, ativos: 0 }
      ),
    [filtered]
  );

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const chartRows = useMemo(
    () =>
      filtered.map(row => ({
        dia: formatDate(row.dia).slice(0, 5),
        total: row.total,
        clientes: row.clientes,
      })),
    [filtered]
  );

  const exportCsv = () =>
    downloadCsv(
      "volume-diario.csv",
      ["Data", "Dia da semana", "Chamados", "Clientes únicos", "Chamados por cliente", "Receptivos", "Ativos"],
      filtered.map(row => [
        formatDate(row.dia),
        WEEKDAY_FULL[dowOf(row.dia)],
        row.total,
        row.clientes,
        row.clientes ? (row.total / row.clientes).toFixed(2).replace(".", ",") : "",
        row.receptivos,
        row.ativos,
      ])
    );

  return (
    <div className="space-y-5">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel
          title="Chamados por dia"
          description={`${nf(filtered.length)} dias no filtro atual · ${nf(totals.total)} chamados`}
        >
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartRows} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="dailyGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a855f7" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="#a855f7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(167,139,250,0.12)" vertical={false} />
                <XAxis
                  dataKey="dia"
                  tick={{ fill: "#a09ab8", fontSize: 10 }}
                  axisLine={{ stroke: "rgba(167,139,250,0.2)" }}
                  tickLine={false}
                  minTickGap={28}
                />
                <YAxis tick={{ fill: "#a09ab8", fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip content={<ChartTooltipContent formatter={value => nf(Number(value))} />} />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Chamados"
                  stroke="#c084fc"
                  strokeWidth={2}
                  fill="url(#dailyGradient)"
                />
                <Area
                  type="monotone"
                  dataKey="clientes"
                  name="Clientes únicos"
                  stroke="#f0abfc"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Resumo por dia da semana" description="Média diária em todo o período" bodyClassName="px-0 py-0">
          <TableWrap className="rounded-none border-0">
            <thead>
              <tr>
                <Th>Dia</Th>
                <Th align="right">Dias</Th>
                <Th align="right">Total</Th>
                <Th align="right">Média/dia</Th>
                <Th align="right">Média únicos</Th>
                <Th align="right">Pico</Th>
              </tr>
            </thead>
            <tbody>
              {data.weekday.map(row => (
                <tr key={row.dow} className="transition hover:bg-white/[0.03]">
                  <Td className="font-medium text-white">{WEEKDAY_SHORT[row.dow]}</Td>
                  <Td align="right" className="mono text-muted-foreground">{nf(row.dias)}</Td>
                  <Td align="right" className="mono">{nf(row.total)}</Td>
                  <Td align="right" className="mono text-violet-200">{nfDecimal(row.mediaChamados)}</Td>
                  <Td align="right" className="mono text-fuchsia-200">{nfDecimal(row.mediaClientes)}</Td>
                  <Td align="right" className="mono text-muted-foreground">{nf(row.pico)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Panel>
      </div>

      <Panel
        title="Série diária"
        description="Busque por data (dd/mm/aaaa ou aaaa-mm-dd) e filtre por dia da semana"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={busca}
                onChange={event => {
                  setBusca(event.target.value);
                  setPage(1);
                }}
                placeholder="Buscar data"
                className="h-8 w-[170px] bg-black/30 pl-8 text-xs"
              />
            </div>
            <Select
              value={diaSemana}
              onValueChange={value => {
                setDiaSemana(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 w-[150px] bg-black/30 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os dias</SelectItem>
                {WEEKDAY_FULL.map((label, index) => (
                  <SelectItem key={label} value={String(index)}>
                    {label}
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
        <TableWrap className="rounded-none border-0">
          <thead>
            <tr>
              <Th>Data</Th>
              <Th>Dia da semana</Th>
              <Th align="right">Chamados</Th>
              <Th align="right">Clientes únicos</Th>
              <Th align="right">Chamados / cliente</Th>
              <Th align="right">Receptivos</Th>
              <Th align="right">Ativos</Th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <EmptyRow colSpan={7} message="Nenhum dia encontrado para o filtro atual." />
            ) : (
              pageRows.map(row => (
                <tr key={row.dia} className="transition hover:bg-white/[0.03]">
                  <Td className="mono font-medium text-white">{formatDate(row.dia)}</Td>
                  <Td className="text-muted-foreground">{WEEKDAY_FULL[dowOf(row.dia)]}</Td>
                  <Td align="right" className="mono">{nf(row.total)}</Td>
                  <Td align="right" className="mono">{nf(row.clientes)}</Td>
                  <Td align="right" className="mono text-violet-200">
                    {row.clientes ? nfDecimal(row.total / row.clientes) : "—"}
                  </Td>
                  <Td align="right" className="mono text-muted-foreground">{nf(row.receptivos)}</Td>
                  <Td align="right" className="mono text-muted-foreground">{nf(row.ativos)}</Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>

        <div className="flex flex-col items-center justify-between gap-2 border-t border-border/50 px-4 py-3 text-xs text-muted-foreground sm:flex-row">
          <span>
            {nf(filtered.length)} dias · total de {nf(totals.total)} chamados · média de{" "}
            {nfDecimal(filtered.length ? totals.total / filtered.length : 0)} por dia
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage(value => Math.max(1, value - 1))}
              disabled={currentPage <= 1}
              className="rounded-md border border-border/80 px-2.5 py-1 transition enabled:hover:text-white disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="mono">
              {currentPage} / {pageCount}
            </span>
            <button
              type="button"
              onClick={() => setPage(value => Math.min(pageCount, value + 1))}
              disabled={currentPage >= pageCount}
              className="rounded-md border border-border/80 px-2.5 py-1 transition enabled:hover:text-white disabled:opacity-40"
            >
              Próxima
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
