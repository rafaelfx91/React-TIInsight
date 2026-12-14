import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Clock4, Timer, TrendingUp, UserCheck } from "lucide-react";
import { KpiCard, Panel } from "@/components/Panel";
import { ChartTooltipContent, TableWrap, Td, Th } from "@/components/TableBits";
import { downloadCsv, duration, humanDuration, nf, pct } from "@/lib/format";
import type { DashboardData, GroupStatRow, WaitDeptRow } from "@/lib/types";

export default function Stats({ data }: { data: DashboardData }) {
  const { summary } = data;
  const receptivo = data.byTipo.find(row => row.chave === "Receptivo");
  const ativo = data.byTipo.find(row => row.chave === "Ativo");

  const deptChart = data.byDepartment
    .filter(row => row.chave !== "Não informado")
    .slice(0, 8)
    .map(row => ({
      nome: row.chave.length > 18 ? `${row.chave.slice(0, 16)}…` : row.chave,
      tempo: Number(((row.tempoMedio ?? 0) / 60).toFixed(1)),
      espera: Number(((row.esperaMedia ?? 0) / 60).toFixed(2)),
    }));

  const exportCsv = () =>
    downloadCsv(
      "tempos-por-departamento.csv",
      ["Departamento", "Atendimentos", "Tempo médio", "1º espera", "Espera média", "Maior espera", "Com transferência"],
      data.byDepartment.map(row => [
        row.chave,
        row.total,
        duration(row.tempoMedio),
        duration(row.espera1Media),
        duration(row.esperaMedia),
        duration(row.maiorEspera),
        row.comTransferencia,
      ])
    );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Tempo médio"
          value={duration(summary.tempoMedioAtendimento)}
          hint="por chamado"
          icon={<Timer className="h-4 w-4" />}
        />
        <KpiCard
          label="1º tempo de espera"
          value={duration(summary.espera1Media)}
          hint="média do primeiro contato"
          icon={<Clock4 className="h-4 w-4" />}
          accent="indigo"
        />
        <KpiCard
          label="Espera média"
          value={duration(summary.esperaMedia)}
          hint="ao longo do atendimento"
          icon={<Clock4 className="h-4 w-4" />}
          accent="fuchsia"
        />
        <KpiCard
          label="Com transferência"
          value={nf(summary.comTransferencia)}
          hint={pct((summary.comTransferencia / Math.max(1, summary.total)) * 100)}
          icon={<TrendingUp className="h-4 w-4" />}
          accent="amber"
        />
        <KpiCard
          label="Tempo médio · Receptivo"
          value={duration(receptivo?.tempoMedio ?? null)}
          hint={`${nf(receptivo?.total ?? 0)} chamados · espera ${duration(receptivo?.esperaMedia ?? null)}`}
          icon={<UserCheck className="h-4 w-4" />}
          accent="violet"
        />
        <KpiCard
          label="Tempo médio · Ativo"
          value={duration(ativo?.tempoMedio ?? null)}
          hint={`${nf(ativo?.total ?? 0)} chamados · espera ${duration(ativo?.esperaMedia ?? null)}`}
          icon={<TrendingUp className="h-4 w-4" />}
          accent="emerald"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel title="Tempo médio por departamento" description="Minutos de atendimento e segundos de espera média">
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptChart} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="rgba(167,139,250,0.12)" vertical={false} />
                <XAxis
                  dataKey="nome"
                  tick={{ fill: "#a09ab8", fontSize: 10 }}
                  axisLine={{ stroke: "rgba(167,139,250,0.2)" }}
                  tickLine={false}
                  interval={0}
                  angle={-12}
                  textAnchor="end"
                  height={48}
                />
                <YAxis tick={{ fill: "#a09ab8", fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip content={<ChartTooltipContent />} cursor={{ fill: "rgba(167,139,250,0.08)" }} />
                <Bar dataKey="tempo" name="Tempo médio (min)" radius={[6, 6, 0, 0]} barSize={28}>
                  {deptChart.map((row, index) => (
                    <Cell key={row.nome} fill={index === 0 ? "#e879f9" : "#8b5cf6"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Departamento com maior espera" description="Onde a espera se concentra nos chamados">
          <div className="space-y-3">
            {data.waitByDept.slice(0, 6).map(row => {
              const max = Math.max(...data.waitByDept.map(item => item.ocorrencias), 1);
              return (
                <div key={row.departamento}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-white">{row.departamento}</span>
                    <span className="mono text-muted-foreground">
                      {nf(row.ocorrencias)} · média {humanDuration(row.esperaMedia)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-400"
                      style={{ width: `${(row.ocorrencias / max) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {data.waitByDept.length === 0 && (
              <p className="text-sm text-muted-foreground">Sem dados de espera na base atual.</p>
            )}
          </div>
        </Panel>
      </div>

      <GroupTable
        title="Por departamento"
        description="Tempos e transferências por departamento"
        rows={data.byDepartment}
        total={summary.total}
        onExport={exportCsv}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <GroupTable title="Por atendente" description="Top 40 atendentes por volume" rows={data.byAgent} total={summary.total} />
        <GroupTable title="Por assunto" description="Top 15 assuntos registrados" rows={data.byAssunto} total={summary.total} />
      </div>

      <WaitTable rows={data.waitByDept} />
    </div>
  );
}

function GroupTable({
  title,
  description,
  rows,
  total,
  onExport,
}: {
  title: string;
  description: string;
  rows: GroupStatRow[];
  total: number;
  onExport?: () => void;
}) {
  return (
    <Panel
      title={title}
      description={description}
      actions={
        onExport && (
          <button
            type="button"
            onClick={onExport}
            className="rounded-md border border-border/80 px-2.5 py-1 text-[11px] text-muted-foreground transition hover:text-white"
          >
            Exportar CSV
          </button>
        )
      }
      bodyClassName="px-0 py-0"
    >
      <div className="max-h-[420px] overflow-y-auto">
        <TableWrap className="rounded-none border-0">
          <thead>
            <tr>
              <Th>Grupo</Th>
              <Th align="right">Chamados</Th>
              <Th align="right">%</Th>
              <Th align="right">Tempo médio</Th>
              <Th align="right">1º espera</Th>
              <Th align="right">Espera média</Th>
              <Th align="right">Maior espera</Th>
              <Th align="right">Transf.</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.chave} className="transition hover:bg-white/[0.03]">
                <Td className="max-w-[220px] truncate font-medium text-white">{row.chave}</Td>
                <Td align="right" className="mono">{nf(row.total)}</Td>
                <Td align="right" className="mono text-muted-foreground">{pct((row.total / Math.max(1, total)) * 100)}</Td>
                <Td align="right" className="mono text-violet-200">{duration(row.tempoMedio)}</Td>
                <Td align="right" className="mono text-muted-foreground">{duration(row.espera1Media)}</Td>
                <Td align="right" className="mono text-fuchsia-200">{duration(row.esperaMedia)}</Td>
                <Td align="right" className="mono text-muted-foreground">{duration(row.maiorEspera)}</Td>
                <Td align="right" className="mono text-muted-foreground">{nf(row.comTransferencia)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </div>
    </Panel>
  );
}

function WaitTable({ rows }: { rows: WaitDeptRow[] }) {
  return (
    <Panel
      title="Maior tempo de espera por departamento"
      description="Departamentos que aparecem como campeões de espera nos chamados"
      bodyClassName="px-0 py-0"
    >
      <TableWrap className="rounded-none border-0">
        <thead>
          <tr>
            <Th>Departamento</Th>
            <Th align="right">Ocorrências</Th>
            <Th align="right">Espera média</Th>
            <Th align="right">Espera máxima</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.departamento} className="transition hover:bg-white/[0.03]">
              <Td className="font-medium text-white">{row.departamento}</Td>
              <Td align="right" className="mono">{nf(row.ocorrencias)}</Td>
              <Td align="right" className="mono text-violet-200">{duration(row.esperaMedia)}</Td>
              <Td align="right" className="mono text-fuchsia-200">{duration(row.esperaMaxima)}</Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
    </Panel>
  );
}
