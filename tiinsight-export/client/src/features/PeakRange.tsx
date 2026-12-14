import { useEffect, useMemo, useState } from "react";
import { BarChart3, CalendarRange, Clock3, Flame, Users } from "lucide-react";
import { Panel, KpiCard } from "@/components/Panel";
import { TableWrap, Td, Th } from "@/components/TableBits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import { formatDate, nf, pct } from "@/lib/format";
import type { DashboardData } from "@/lib/types";

function toDate(value: string | null | undefined): string {
  return value?.slice(0, 10) ?? "";
}

export default function PeakRange({ data }: { data: DashboardData }) {
  const initialDe = toDate(data.summary.primeiroChamado);
  const initialAte = toDate(data.summary.ultimoChamado);
  const [de, setDe] = useState(initialDe);
  const [ate, setAte] = useState(initialAte);
  const [applied, setApplied] = useState({ de: initialDe, ate: initialAte });

  useEffect(() => {
    if (!de && initialDe) setDe(initialDe);
    if (!ate && initialAte) setAte(initialAte);
    if (!applied.de && initialDe) setApplied({ de: initialDe, ate: initialAte });
  }, [initialAte, initialDe, applied.de, ate, de]);

  const validRange = Boolean(applied.de && applied.ate && applied.ate >= applied.de);
  const query = trpc.analytics.peakRange.useQuery(applied, {
    enabled: validRange,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const chartRows = useMemo(() => query.data?.horas.slice(0, 10) ?? [], [query.data?.horas]);
  const ranking = useMemo(
    () => new Map((query.data?.horas.filter(row => row.total > 0) ?? []).map((row, index) => [row.hora, index + 1])),
    [query.data?.horas]
  );
  const max = chartRows[0]?.total ?? 1;

  const apply = () => {
    if (!de || !ate) return;
    if (ate < de) return;
    setApplied({ de, ate });
  };

  return (
    <div className="space-y-5">
      <Panel title="Escolha o período" description="Veja um dia específico ou compare qualquer intervalo da sua base.">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="space-y-1.5">
            <label htmlFor="peak-de" className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Data inicial</label>
            <Input id="peak-de" type="date" value={de} onChange={event => setDe(event.target.value)} className="h-10 bg-black/30" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="peak-ate" className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Data final</label>
            <Input id="peak-ate" type="date" value={ate} onChange={event => setAte(event.target.value)} className="h-10 bg-black/30" />
          </div>
          <Button type="button" onClick={apply} disabled={!de || !ate || ate < de} className="h-10 bg-violet-600 hover:bg-violet-500">
            <CalendarRange className="mr-2 h-4 w-4" /> Aplicar período
          </Button>
          {ate && de && <p className="pb-2 text-xs text-muted-foreground">{formatDate(de)} até {formatDate(ate)}</p>}
        </div>
        {ate < de && <p className="mt-2 text-xs text-red-200">A data final precisa ser igual ou posterior à data inicial.</p>}
      </Panel>

      {query.isLoading && <div className="panel h-[260px] animate-pulse bg-white/[0.02]" />}
      {query.isError && <Panel title="Não foi possível consultar o período"><p className="text-sm text-red-200">{query.error.message}</p></Panel>}
      {query.data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Chamados no período" value={nf(query.data.total)} hint={`${formatDate(query.data.de)} até ${formatDate(query.data.ate)}`} icon={<BarChart3 className="h-4 w-4" />} accent="violet" />
            <KpiCard label="Clientes únicos" value={nf(query.data.clientes)} hint="Com chamado no intervalo" icon={<Users className="h-4 w-4" />} accent="indigo" />
            <KpiCard label="Horário de pico" value={query.data.pico?.faixa ?? "—"} hint={query.data.pico ? `${nf(query.data.pico.total)} chamados` : "Nenhum chamado"} icon={<Flame className="h-4 w-4" />} accent="fuchsia" />
            <KpiCard label="Participação do pico" value={pct(query.data.pico?.percentual ?? 0)} hint="Do total no período" icon={<Clock3 className="h-4 w-4" />} accent="amber" />
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <Panel title="Horários de maior movimento" description="As 10 faixas com mais chamados no período selecionado">
              <div className="space-y-3">
                {chartRows.map((row, index) => (
                  <div key={row.hora} className="grid grid-cols-[92px_1fr_58px] items-center gap-3 text-xs">
                    <span className={index === 0 ? "font-medium text-fuchsia-200" : "text-muted-foreground"}>{row.faixa}</span>
                    <div className="h-3 overflow-hidden rounded-full bg-white/5"><div className={`h-full rounded-full ${index === 0 ? "bg-fuchsia-400" : "bg-violet-600"}`} style={{ width: `${Math.max(2, (row.total / max) * 100)}%` }} /></div>
                    <span className="mono text-right text-white">{nf(row.total)}</span>
                  </div>
                ))}
                {!chartRows.length && <p className="py-10 text-center text-sm text-muted-foreground">Nenhum chamado no período selecionado.</p>}
              </div>
            </Panel>

            <Panel title="Leitura rápida" description="Como usar o resultado para organizar a operação">
              <div className="space-y-4 text-sm text-muted-foreground">
                <div className="rounded-xl border border-fuchsia-500/25 bg-fuchsia-500/10 p-4"><p className="text-[11px] uppercase tracking-wider text-fuchsia-200/80">Pico identificado</p><p className="mono mt-1 text-2xl font-semibold text-white">{query.data.pico?.faixa ?? "—"}</p><p className="mt-1 text-xs">{query.data.pico ? `${nf(query.data.pico.total)} chamados, ${pct(query.data.pico.percentual)} do período.` : "Não há chamados nesse intervalo."}</p></div>
                <p>Use o horário de pico para reforçar a escala, antecipar triagens e deixar respostas prontas antes do aumento de demanda.</p>
                <div className="flex items-center gap-2 rounded-lg border border-violet-500/25 bg-violet-500/10 px-3 py-2 text-xs text-violet-100"><Clock3 className="h-4 w-4" /> Escolha apenas um dia para uma visão diária detalhada.</div>
              </div>
            </Panel>
          </div>

          <Panel title="Distribuição completa por horário" description="Inclui faixas sem chamados para facilitar a comparação" bodyClassName="px-0 py-0">
            <TableWrap className="rounded-none border-0">
              <thead><tr><Th align="center">#</Th><Th>Faixa</Th><Th align="right">Chamados</Th><Th align="right">Clientes</Th><Th align="right">%</Th><Th align="right">Receptivos</Th><Th align="right">Ativos</Th><Th>Participação</Th></tr></thead>
              <tbody>{query.data.horas.map(row => <tr key={row.hora} className="transition hover:bg-white/[0.03]"><Td align="center" className="mono text-muted-foreground">{ranking.get(row.hora) ?? "—"}</Td><Td className={ranking.get(row.hora) === 1 ? "font-medium text-fuchsia-200" : "text-white"}>{row.faixa}</Td><Td align="right" className="mono">{nf(row.total)}</Td><Td align="right" className="mono text-muted-foreground">{nf(row.clientes)}</Td><Td align="right" className="mono text-violet-200">{pct(row.percentual)}</Td><Td align="right" className="mono">{nf(row.receptivos)}</Td><Td align="right" className="mono">{nf(row.ativos)}</Td><Td className="w-[180px]"><div className="h-2 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-400" style={{ width: `${Math.min(100, row.percentual * 5)}%` }} /></div></Td></tr>)}</tbody>
            </TableWrap>
          </Panel>
        </>
      )}
    </div>
  );
}
