import { useMemo, useState } from "react";
import { Panel } from "@/components/Panel";
import { TableWrap, Td, Th } from "@/components/TableBits";
import { hourLabel, nf, pct, WEEKDAY_SHORT } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardData } from "@/lib/types";

type Metric = "total" | "clientes";

export default function Heatmap({ data }: { data: DashboardData }) {
  const [metric, setMetric] = useState<Metric>("total");

  const porCliente = metric === "clientes";
  // Clientes únicos não podem ser somados entre células (o mesmo cliente aparece
  // em várias faixas), então os totais só fazem sentido no modo de chamados.
  const totalLabel = (value: number) => (porCliente ? "—" : nf(value));

  const { grid, max, rowTotals, colTotals, grandTotal } = useMemo(() => {
    const grid = new Map<string, number>();
    let max = 0;
    for (const row of data.matrix) {
      const value = metric === "total" ? row.total : row.clientes;
      grid.set(`${row.dow}-${row.hora}`, value);
      max = Math.max(max, value);
    }
    const rowTotals = Array.from({ length: 24 }, (_, hora) =>
      data.matrix.filter(row => row.hora === hora).reduce((acc, row) => acc + (metric === "total" ? row.total : row.clientes), 0)
    );
    const colTotals = Array.from({ length: 7 }, (_, dow) =>
      data.matrix.filter(row => row.dow === dow).reduce((acc, row) => acc + (metric === "total" ? row.total : row.clientes), 0)
    );
    return {
      grid,
      max: max || 1,
      rowTotals,
      colTotals,
      grandTotal: rowTotals.reduce((acc, value) => acc + value, 0),
    };
  }, [data.matrix, metric]);

  // Total de chamados por dia da semana (independente do modo do mapa),
  // usado no percentual da tabela de picos.
  const dowChamados = useMemo(
    () =>
      Array.from({ length: 7 }, (_, dow) =>
        data.matrix.filter(row => row.dow === dow).reduce((acc, row) => acc + row.total, 0)
      ),
    [data.matrix]
  );

  const peaks = useMemo(
    () =>
      Array.from({ length: 7 }, (_, dow) => {
        const rows = data.matrix
          .filter(row => row.dow === dow)
          .sort((a, b) => b.total - a.total)
          .slice(0, 2);
        return { dow, first: rows[0], second: rows[1] };
      }),
    [data.matrix]
  );

  const color = (value: number): string => {
    if (!value) return "transparent";
    const ratio = Math.pow(value / max, 0.65);
    return `rgba(139, 92, 246, ${0.08 + ratio * 0.72})`;
  };

  return (
    <div className="space-y-5">
      <Panel
        title="Mapa de calor · dia da semana x faixa de horário"
        description={
          porCliente
            ? "Clientes únicos por combinação — totais não são somáveis porque um cliente pode aparecer em várias faixas"
            : "Quanto mais intenso o roxo, maior o volume naquela combinação"
        }
        actions={
          <div className="flex rounded-lg border border-border/80 bg-black/30 p-0.5 text-[11px]">
            {[
              { key: "total" as Metric, label: "Chamados" },
              { key: "clientes" as Metric, label: "Clientes únicos" },
            ].map(option => (
              <button
                key={option.key}
                type="button"
                onClick={() => setMetric(option.key)}
                className={cn(
                  "rounded-md px-2.5 py-1 transition",
                  metric === option.key ? "bg-violet-600 text-white" : "text-muted-foreground hover:text-white"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        }
        bodyClassName="px-0 py-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 border-b border-border/70 bg-[#120e1d] px-2 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Faixa
                </th>
                {WEEKDAY_SHORT.map(day => (
                  <th
                    key={day}
                    className="border-b border-border/70 bg-[#120e1d] px-2 py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    {day}
                  </th>
                ))}
                <th className="border-b border-l border-border/70 bg-[#120e1d] px-2 py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 24 }, (_, hora) => (
                <tr key={hora}>
                  <td className="sticky left-0 z-10 border-b border-border/40 bg-[#0b0913] px-2 py-1 text-[11px] text-muted-foreground">
                    {hourLabel(hora)}
                  </td>
                  {Array.from({ length: 7 }, (_, dow) => {
                    const value = grid.get(`${dow}-${hora}`) ?? 0;
                    return (
                      <td
                        key={dow}
                        title={`${WEEKDAY_SHORT[dow]} · ${hourLabel(hora)} · ${nf(value)}`}
                        className="border-b border-border/30 p-0 text-center"
                      >
                        <div
                          className="mono flex h-7 items-center justify-center text-[11px] text-white/90 transition hover:ring-1 hover:ring-violet-300/60"
                          style={{ backgroundColor: color(value) }}
                        >
                          {value ? nf(value) : <span className="text-white/15">·</span>}
                        </div>
                      </td>
                    );
                  })}
                  <td className="mono border-b border-l border-border/40 px-2 py-1 text-center text-[11px] text-violet-200">
                    {totalLabel(rowTotals[hora])}
                  </td>
                </tr>
              ))}
              <tr className="bg-white/[0.04]">
                <td className="sticky left-0 z-10 bg-[#0f0b1a] px-2 py-2 text-[11px] font-semibold text-white">
                  Total
                </td>
                {colTotals.map((value, dow) => (
                  <td key={dow} className="mono px-2 py-2 text-center text-[11px] font-semibold text-white">
                    {totalLabel(value)}
                  </td>
                ))}
                <td className="mono border-l border-border/40 px-2 py-2 text-center text-[11px] font-semibold text-violet-200">
                  {totalLabel(grandTotal)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel
        title="1º e 2º horário de pico por dia da semana"
        description="Considerando o volume total de chamados"
        bodyClassName="px-0 py-0"
      >
        <TableWrap className="rounded-none border-0">
          <thead>
            <tr>
              <Th>Dia da semana</Th>
              <Th>1º pico</Th>
              <Th align="right">Chamados</Th>
              <Th>2º pico</Th>
              <Th align="right">Chamados</Th>
              <Th align="right">% do total do dia</Th>
            </tr>
          </thead>
          <tbody>
            {peaks.map(({ dow, first, second }) => (
              <tr key={dow} className="transition hover:bg-white/[0.03]">
                <Td className="font-medium text-white">{WEEKDAY_SHORT[dow]}</Td>
                <Td className="text-violet-200">{first ? hourLabel(first.hora) : "—"}</Td>
                <Td align="right" className="mono">{nf(first?.total ?? 0)}</Td>
                <Td className="text-fuchsia-200">{second ? hourLabel(second.hora) : "—"}</Td>
                <Td align="right" className="mono">{nf(second?.total ?? 0)}</Td>
                <Td align="right" className="mono text-muted-foreground">
                  {pct(dowChamados[dow] ? ((first?.total ?? 0) / dowChamados[dow]) * 100 : 0)}
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Panel>
    </div>
  );
}
