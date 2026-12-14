import { useEffect, useMemo, useState } from "react";
import { BarChart3, CalendarDays, Clock3, Flame, Users } from "lucide-react";
import { Panel, KpiCard } from "@/components/Panel";
import { TableWrap, Td, Th } from "@/components/TableBits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import { formatDate, nf, pct } from "@/lib/format";
import type { DashboardData } from "@/lib/types";

const dateOnly = (value: string | null | undefined) => value?.slice(0, 10) ?? "";

export default function DailyRange({ data }: { data: DashboardData }) {
  const initialDe = dateOnly(data.summary.primeiroChamado);
  const initialAte = dateOnly(data.summary.ultimoChamado);
  const [de, setDe] = useState(initialDe);
  const [ate, setAte] = useState(initialAte);
  const [applied, setApplied] = useState({ de: initialDe, ate: initialAte });
  useEffect(() => {
    if (!de && initialDe) setDe(initialDe);
    if (!ate && initialAte) setAte(initialAte);
  }, [ate, de, initialAte, initialDe]);
  const valid = Boolean(applied.de && applied.ate && applied.ate >= applied.de);
  const query = trpc.analytics.dailyRange.useQuery(applied, { enabled: valid, staleTime: 60_000, refetchOnWindowFocus: false });
  const days = query.data?.dias ?? [];
  const busiestDay = useMemo(() => days.reduce<(typeof days)[number] | null>((best, day) => !best || day.total > best.total ? day : best, null), [days]);
  const busiestPeak = useMemo(() => days.reduce<(typeof days)[number] | null>((best, day) => !day.pico || (best?.pico && day.pico.total >= best.pico.total) ? best : day, null), [days]);
  const max = Math.max(1, ...days.map(day => day.total));
  const apply = () => { if (de && ate && ate >= de) setApplied({ de, ate }); };

  return <div className="space-y-5">
    <Panel title="Período do relatório diário" description="Escolha as datas e veja cada dia separado, com volume e seu horário de pico.">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="space-y-1.5"><label htmlFor="daily-de" className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Data inicial</label><Input id="daily-de" type="date" value={de} onChange={event => setDe(event.target.value)} className="h-10 bg-black/30" /></div>
        <div className="space-y-1.5"><label htmlFor="daily-ate" className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Data final</label><Input id="daily-ate" type="date" value={ate} onChange={event => setAte(event.target.value)} className="h-10 bg-black/30" /></div>
        <Button type="button" onClick={apply} disabled={!de || !ate || ate < de} className="h-10 bg-violet-600 hover:bg-violet-500"><CalendarDays className="mr-2 h-4 w-4" /> Gerar relatório</Button>
        {de && ate && <p className="pb-2 text-xs text-muted-foreground">{formatDate(de)} até {formatDate(ate)}</p>}
      </div>
      {ate < de && <p className="mt-2 text-xs text-red-200">A data final precisa ser igual ou posterior à data inicial.</p>}
    </Panel>

    {query.isLoading && <div className="panel h-[340px] animate-pulse bg-white/[0.02]" />}
    {query.isError && <Panel title="Erro no relatório"><p className="text-sm text-red-200">{query.error.message}</p></Panel>}
    {query.data && <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Chamados no período" value={nf(query.data.total)} hint={`${formatDate(query.data.de)} até ${formatDate(query.data.ate)}`} icon={<BarChart3 className="h-4 w-4" />} accent="violet" />
        <KpiCard label="Dias com chamados" value={nf(query.data.diasComChamados)} hint="Cada dia aparece abaixo" icon={<CalendarDays className="h-4 w-4" />} accent="indigo" />
        <KpiCard label="Dia de maior volume" value={busiestDay ? formatDate(busiestDay.data) : "—"} hint={busiestDay ? `${nf(busiestDay.total)} chamados` : "Sem dados"} icon={<Flame className="h-4 w-4" />} accent="fuchsia" />
        <KpiCard label="Maior pico horário" value={busiestPeak?.pico?.faixa ?? "—"} hint={busiestPeak?.pico ? `${nf(busiestPeak.pico.total)} chamados em ${formatDate(busiestPeak.data)}` : "Sem dados"} icon={<Clock3 className="h-4 w-4" />} accent="amber" />
      </div>

      <Panel title="Volume diário" description="Cada linha representa um dia dentro do período escolhido.">
        <div className="space-y-3">{days.map((day, index) => <div key={day.data} className="rounded-xl border border-border/60 bg-black/20 p-3"><div className="grid gap-3 lg:grid-cols-[105px_90px_1fr_170px] lg:items-center"><div><p className="font-medium text-white">{formatDate(day.data)}</p><p className="text-[11px] text-muted-foreground">{index + 1}º dia com chamados</p></div><div><p className="mono text-lg font-semibold text-violet-200">{nf(day.total)}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">chamados</p></div><div><div className="mb-1 flex justify-between text-[11px] text-muted-foreground"><span>Volume do período</span><span>{pct(day.percentual)}</span></div><div className="h-2.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-400" style={{ width: `${Math.max(2, (day.total / max) * 100)}%` }} /></div></div><div className="rounded-lg border border-fuchsia-500/20 bg-fuchsia-500/[0.06] px-3 py-2"><p className="text-[10px] uppercase tracking-wider text-fuchsia-200/70">Horário mais movimentado</p><p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-white"><Clock3 className="h-3.5 w-3.5 text-fuchsia-300" />{day.pico?.faixa ?? "—"} {day.pico ? <span className="text-xs font-normal text-muted-foreground">· {nf(day.pico.total)} chamados</span> : null}</p></div></div></div>)}{!days.length && <div className="py-12 text-center text-sm text-muted-foreground">Nenhum chamado no período selecionado.</div>}</div>
      </Panel>

      <Panel title="Tabela diária detalhada" description="Quantidade, volume relativo, clientes e distribuição por tipo" bodyClassName="px-0 py-0">
        <TableWrap className="rounded-none border-0"><thead><tr><Th>Data</Th><Th align="right">Chamados</Th><Th align="right">Volume</Th><Th align="right">Clientes únicos</Th><Th align="right">Receptivos</Th><Th align="right">Ativos</Th><Th>Horário de pico</Th><Th align="right">Chamados no pico</Th></tr></thead><tbody>{days.map(day => <tr key={day.data} className="transition hover:bg-white/[0.03]"><Td className="font-medium text-white">{formatDate(day.data)}</Td><Td align="right" className="mono">{nf(day.total)}</Td><Td align="right" className="mono text-violet-200">{pct(day.percentual)}</Td><Td align="right" className="mono text-muted-foreground">{nf(day.clientes)}</Td><Td align="right" className="mono">{nf(day.receptivos)}</Td><Td align="right" className="mono">{nf(day.ativos)}</Td><Td className="text-fuchsia-200">{day.pico?.faixa ?? "—"}</Td><Td align="right" className="mono">{nf(day.pico?.total ?? 0)}</Td></tr>)}</tbody></TableWrap>
      </Panel>

      <Panel title="Como usar este relatório" description="Ações para a operação">
        <div className="grid gap-3 text-sm text-muted-foreground md:grid-cols-3"><p className="flex gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" /><span>Use os dias de maior volume para dimensionar a escala e preparar a equipe.</span></p><p className="flex gap-2"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" /><span>Reforce a triagem antes do horário de pico indicado em cada dia.</span></p><p className="flex gap-2"><BarChart3 className="mt-0.5 h-4 w-4 shrink-0 text-fuchsia-300" /><span>Compare o percentual diário para identificar concentração de demanda.</span></p></div>
      </Panel>
    </>}
  </div>;
}
