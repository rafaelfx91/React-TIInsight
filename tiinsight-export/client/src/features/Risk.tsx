import { AlertTriangle, CheckCircle2, Clock3, ShieldCheck, ShieldAlert, TrendingUp, Users } from "lucide-react";
import { Panel, KpiCard } from "@/components/Panel";
import { TableWrap, Td, Th } from "@/components/TableBits";
import { trpc } from "@/lib/trpc";
import { humanDuration, nf, pct } from "@/lib/format";
import type { RiskClient } from "@/lib/types";

const styles: Record<RiskClient["nivel"], string> = {
  Crítico: "border-red-500/30 bg-red-500/10 text-red-200",
  Alto: "border-amber-500/30 bg-amber-500/10 text-amber-200",
  Moderado: "border-violet-500/30 bg-violet-500/10 text-violet-200",
  Baixo: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
};

export default function Risk() {
  const query = trpc.analytics.risk.useQuery(undefined, { staleTime: 60_000, refetchOnWindowFocus: false });
  if (query.isLoading) return <div className="space-y-4"><div className="panel h-32 animate-pulse bg-white/[0.02]" /><div className="panel h-96 animate-pulse bg-white/[0.02]" /></div>;
  if (query.isError) return <Panel title="Análise de risco"><p className="text-sm text-red-200">{query.error.message}</p></Panel>;
  const data = query.data;
  if (!data) return null;
  const top = data.clientes.slice(0, 10);
  const riskClass = data.resumo.nivel === "Crítico" ? "border-red-500/30 bg-red-500/10" : data.resumo.nivel === "Alto" ? "border-amber-500/30 bg-amber-500/10" : "border-violet-500/30 bg-violet-500/10";

  return <div className="space-y-5">
    <div className={`rounded-xl border px-4 py-4 sm:px-5 ${riskClass}`}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div><p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-white/70"><ShieldAlert className="h-4 w-4" /> Diagnóstico operacional</p><h2 className="mt-1 text-xl font-semibold text-white">Análise de risco da operação</h2><p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/70">Identifique onde o suporte pode sofrer impacto: clientes concentradores, reincidência, espera elevada, atendimentos longos e transferências.</p></div>
        <div className="rounded-xl border border-white/15 bg-black/20 px-5 py-3 text-center"><p className="text-[10px] uppercase tracking-wider text-white/60">Risco geral</p><p className="mono mt-1 text-3xl font-semibold text-white">{data.resumo.scoreGeral}<span className="text-sm font-normal text-white/50">/100</span></p><span className={`rounded-full border px-2 py-0.5 text-[11px] ${styles[data.resumo.nivel]}`}>{data.resumo.nivel}</span></div>
      </div>
    </div>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label="Clientes críticos" value={nf(data.resumo.clientesCriticos)} hint="Intervenção imediata" icon={<ShieldAlert className="h-4 w-4" />} accent="fuchsia" />
      <KpiCard label="Clientes em alto risco" value={nf(data.resumo.clientesAltoRisco)} hint="Plano preventivo" icon={<AlertTriangle className="h-4 w-4" />} accent="amber" />
      <KpiCard label="Chamados em risco" value={nf(data.resumo.chamadosEmRisco)} hint={`${pct(data.resumo.percentualEmRisco)} da base`} icon={<TrendingUp className="h-4 w-4" />} accent="violet" />
      <KpiCard label="Transferências" value={nf(data.resumo.transferencias)} hint={`Espera média ${humanDuration(data.resumo.esperaMedia)}`} icon={<Users className="h-4 w-4" />} accent="indigo" />
    </div>

    <Panel title="Prioridades de risco por cliente" description="Use esta fila para agir antes que o problema vire mais chamados.">
      <TableWrap><thead><tr><Th>Cliente</Th><Th>Nível</Th><Th align="right">Score</Th><Th align="right">Chamados</Th><Th align="right">Recentes</Th><Th align="right">Espera</Th><Th align="right">Transferências</Th><Th>Sinais</Th></tr></thead><tbody>{top.map(client => <tr key={client.clientKey} className="transition hover:bg-white/[0.03]"><Td><p className="min-w-[150px] font-medium text-white">{client.nome}</p></Td><Td><span className={`rounded-full border px-2 py-1 text-[11px] ${styles[client.nivel]}`}>{client.nivel}</span></Td><Td align="right" className="mono font-semibold text-white">{client.score}</Td><Td align="right" className="mono">{nf(client.total)}</Td><Td align="right" className="mono">{nf(client.recentes)}</Td><Td align="right" className="mono">{humanDuration(client.esperaMedia)}</Td><Td align="right" className="mono">{nf(client.transferencias)}</Td><Td><div className="flex max-w-[260px] flex-wrap gap-1">{(client.sinais.length ? client.sinais : ["sem sinal relevante"]).map(sinal => <span key={sinal} className="rounded bg-white/[0.06] px-1.5 py-1 text-[10px] text-muted-foreground">{sinal}</span>)}</div></Td></tr>)}</tbody></TableWrap>
    </Panel>

    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title="Departamentos com maior risco" description="Combinação de concentração, espera e transferências.">
        <div className="space-y-3">{data.departamentos.slice(0, 8).map((item, index) => <div key={item.nome} className="flex items-center gap-3 rounded-lg border border-border/50 bg-black/20 px-3 py-2.5"><span className="mono w-5 text-xs text-muted-foreground">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-white">{item.nome}</p><p className="mt-0.5 text-xs text-muted-foreground">{nf(item.total)} chamados · espera {humanDuration(item.esperaMedia)} · {nf(item.transferencias)} transferências</p></div><span className="mono text-sm text-amber-200">{item.score}</span></div>)}</div>
      </Panel>
      <Panel title="Plano de mitigação" description="Ações recomendadas para reduzir o risco.">
        <div className="space-y-3 text-sm text-muted-foreground"><p className="flex gap-3"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /><span><strong className="text-white">Críticos:</strong> fazer contato preventivo e envolver o responsável da conta.</span></p><p className="flex gap-3"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" /><span><strong className="text-white">Espera:</strong> revisar triagem, SLA e escala nos horários de maior pressão.</span></p><p className="flex gap-3"><TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" /><span><strong className="text-white">Reincidência:</strong> criar FAQ, treinamento ou checklist para os assuntos repetidos.</span></p><p className="flex gap-3"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /><span><strong className="text-white">Acompanhamento:</strong> atualize a planilha e compare o score após as ações.</span></p></div>
      </Panel>
    </div>
  </div>;
}
