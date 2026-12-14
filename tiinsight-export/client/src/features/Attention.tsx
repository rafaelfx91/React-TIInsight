import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Lightbulb,
  ShieldAlert,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { Panel, KpiCard } from "@/components/Panel";
import { TableWrap, Td, Th } from "@/components/TableBits";
import { trpc } from "@/lib/trpc";
import { formatDate, humanDuration, nf, pct } from "@/lib/format";
import type { AttentionClient } from "@/lib/types";

const levelStyles: Record<AttentionClient["nivel"], string> = {
  Crítico: "border-red-500/30 bg-red-500/10 text-red-200",
  Alto: "border-amber-500/30 bg-amber-500/10 text-amber-200",
  Moderado: "border-violet-500/30 bg-violet-500/10 text-violet-200",
  Monitorar: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
};

function LoadingAttention() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="panel h-[112px] animate-pulse bg-white/[0.02]" />
        ))}
      </div>
      <div className="panel h-[430px] animate-pulse bg-white/[0.02]" />
    </div>
  );
}

export default function Attention() {
  const query = trpc.analytics.attention.useQuery(undefined, {
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  if (query.isLoading) return <LoadingAttention />;
  if (query.isError) {
    return (
      <Panel title="Atenção aos clientes" description="Não foi possível gerar a recomendação agora.">
        <p className="text-sm text-red-200">{query.error.message}</p>
      </Panel>
    );
  }

  const data = query.data;
  if (!data || data.resumo.clientesAnalisados === 0) {
    return (
      <Panel title="Atenção aos clientes" description="A análise será preenchida depois que houver chamados importados.">
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <Target className="h-8 w-8 text-violet-300" />
          <p className="max-w-md text-sm text-muted-foreground">Importe uma planilha com histórico de chamados para identificar clientes que precisam de ação preventiva.</p>
        </div>
      </Panel>
    );
  }

  const topClients = data.clientes.slice(0, 10);
  const first = topClients[0];

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-violet-500/30 bg-gradient-to-r from-violet-600/15 via-fuchsia-500/10 to-transparent px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-violet-200">
              <ShieldAlert className="h-4 w-4" /> Final de atendimento
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-white">Onde agir para diminuir o suporte</h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-violet-100/75">
              O ranking combina volume de chamados, reincidência recente, espera, duração do atendimento e transferências. Comece pelos clientes críticos e altos para atacar causas recorrentes, não apenas chamados isolados.
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-violet-400/30 bg-black/20 px-3 py-1.5 text-xs text-violet-100">{data.periodoRecente}</span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Clientes analisados" value={nf(data.resumo.clientesAnalisados)} hint="Após as exclusões configuradas" icon={<Users className="h-4 w-4" />} accent="violet" />
        <KpiCard label="Atenção crítica" value={nf(data.resumo.criticos)} hint="Ação prioritária" icon={<ShieldAlert className="h-4 w-4" />} accent="fuchsia" />
        <KpiCard label="Atenção alta" value={nf(data.resumo.altos)} hint="Revisar nas próximas ações" icon={<AlertTriangle className="h-4 w-4" />} accent="amber" />
        <KpiCard label="Chamados prioritários" value={nf(data.resumo.chamadosPrioritarios)} hint={`${pct(data.resumo.percentualChamadosPrioritarios)} da base`} icon={<TrendingUp className="h-4 w-4" />} accent="indigo" />
      </div>

      {first && (
        <Panel title="Conclusão executiva" description="O primeiro cliente da fila concentra o maior potencial imediato de redução de suporte.">
          <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
            <div className="rounded-xl border border-red-500/25 bg-red-500/[0.07] p-4">
              <p className="text-[11px] uppercase tracking-[0.14em] text-red-200/70">Prioridade nº 1</p>
              <div className="mt-2 flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-white">{first.nome}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{first.telefone || "Telefone não informado"}</p>
                </div>
                <span className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${levelStyles[first.nivel]}`}>{first.nivel}</span>
              </div>
              <p className="mt-4 text-3xl font-semibold text-white">{first.score}<span className="ml-1 text-sm font-normal text-muted-foreground">/ 100</span></p>
              <p className="mt-1 text-xs text-muted-foreground">{nf(first.total)} chamados · {pct(first.percentual)} da base</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-black/20 p-4">
              <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-violet-200"><Lightbulb className="h-4 w-4" /> Próxima ação recomendada</p>
              <p className="mt-3 text-sm leading-relaxed text-white">{first.recomendacao}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {first.motivos.map(motivo => <span key={motivo} className="rounded-full border border-violet-500/25 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-100">{motivo}</span>)}
              </div>
            </div>
          </div>
        </Panel>
      )}

      <Panel title="Fila de clientes que precisam de atenção" description="Priorize os 10 primeiros e registre uma ação preventiva para cada cliente.">
        <TableWrap>
          <thead>
            <tr>
              <Th>Cliente</Th>
              <Th>Nível</Th>
              <Th align="right">Score</Th>
              <Th align="right">Chamados</Th>
              <Th align="right">Recentes</Th>
              <Th align="right">Espera média</Th>
              <Th>Motivos principais</Th>
              <Th>Recomendação</Th>
            </tr>
          </thead>
          <tbody>
            {topClients.map(client => (
              <tr key={client.clientKey} className="transition hover:bg-white/[0.03]">
                <Td>
                  <div className="min-w-[150px]"><p className="font-medium text-white">{client.nome}</p><p className="mt-0.5 text-[11px] text-muted-foreground">{client.telefone || "Telefone não informado"}</p></div>
                </Td>
                <Td><span className={`rounded-full border px-2 py-1 text-[11px] font-medium ${levelStyles[client.nivel]}`}>{client.nivel}</span></Td>
                <Td align="right" className="mono font-semibold text-white">{client.score}</Td>
                <Td align="right" className="mono">{nf(client.total)}<span className="block text-[10px] text-muted-foreground">{pct(client.percentual)}</span></Td>
                <Td align="right" className="mono">{nf(client.recentes)}</Td>
                <Td align="right" className="mono">{humanDuration(client.esperaMedia)}</Td>
                <Td><div className="flex max-w-[220px] flex-wrap gap-1">{client.motivos.map(motivo => <span key={motivo} className="rounded bg-white/[0.06] px-1.5 py-1 text-[10px] text-muted-foreground">{motivo}</span>)}</div></Td>
                <Td><p className="min-w-[230px] max-w-[340px] text-xs leading-relaxed text-muted-foreground">{client.recomendacao}</p></Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Como reduzir o suporte" description="Sequência sugerida para a equipe">
          <ol className="space-y-3 text-sm text-muted-foreground">
            <li className="flex gap-3"><span className="mono flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-xs text-violet-200">1</span><span><strong className="text-white">Atacar reincidência:</strong> contato preventivo com os clientes que voltaram a chamar nos últimos 90 dias.</span></li>
            <li className="flex gap-3"><span className="mono flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-xs text-violet-200">2</span><span><strong className="text-white">Criar orientação:</strong> transformar os assuntos repetidos em FAQ, tutorial ou checklist.</span></li>
            <li className="flex gap-3"><span className="mono flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-xs text-violet-200">3</span><span><strong className="text-white">Medir o efeito:</strong> revisar este menu após a próxima importação e comparar volume e espera.</span></li>
          </ol>
        </Panel>
        <Panel title="Indicadores de sucesso" description="O que deve cair após as ações">
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-emerald-300" /><span className="text-muted-foreground">Chamados recentes por cliente</span></div>
            <div className="flex items-center gap-3"><Clock3 className="h-4 w-4 text-amber-300" /><span className="text-muted-foreground">Tempo médio de espera</span></div>
            <div className="flex items-center gap-3"><TrendingUp className="h-4 w-4 text-violet-300" /><span className="text-muted-foreground">Transferências e reaberturas</span></div>
          </div>
        </Panel>
        <Panel title="Leitura do score" description="Interpretação da fila">
          <div className="space-y-2 text-xs text-muted-foreground">
            <p><span className="font-medium text-red-200">Crítico:</span> agir primeiro e envolver responsável.</p>
            <p><span className="font-medium text-amber-200">Alto:</span> planejar ação preventiva nesta semana.</p>
            <p><span className="font-medium text-violet-200">Moderado:</span> investigar padrão e acompanhar.</p>
            <p><span className="font-medium text-emerald-200">Monitorar:</span> manter no acompanhamento mensal.</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
