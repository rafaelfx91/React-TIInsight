import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Ban, Search } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/Panel";
import { ChartTooltipContent, EmptyRow, TableWrap, Td, Th } from "@/components/TableBits";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { downloadCsv, formatDateTime, nf, normalizeText, pct } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import type { ClientRow, DashboardData } from "@/lib/types";

const PAGE_SIZE = 20;

export default function Clients({
  data,
  onGoToSettings,
}: {
  data: DashboardData;
  onGoToSettings: () => void;
}) {
  const [busca, setBusca] = useState("");
  const [page, setPage] = useState(1);
  const [toExclude, setToExclude] = useState<ClientRow | null>(null);

  const utils = trpc.useUtils();
  const addExclusion = trpc.exclusions.add.useMutation({
    onSuccess: async () => {
      toast.success(`${toExclude?.nome} foi adicionado à lista de exclusão.`);
      setToExclude(null);
      await Promise.all([utils.analytics.dashboard.invalidate(), utils.exclusions.list.invalidate()]);
    },
    onError: error => toast.error(error.message),
  });

  const filtered = useMemo(() => {
    const term = normalizeText(busca);
    if (!term) return data.clients;
    const digitos = busca.replace(/\D+/g, "");
    return data.clients.filter(
      row =>
        normalizeText(row.nome).includes(term) ||
        (digitos.length >= 3 && row.telefone.includes(digitos)) ||
        normalizeText(row.telefoneFormatado).includes(term)
    );
  }, [data.clients, busca]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const top30 = data.clients.slice(0, 30).map(row => ({
    nome: row.nome.length > 26 ? `${row.nome.slice(0, 24)}…` : row.nome,
    total: row.total,
    nomeCompleto: row.nome,
  }));

  const exportCsv = () =>
    downloadCsv(
      "ranking-clientes.csv",
      ["Posição", "Cliente", "Telefone", "Atendimentos", "Receptivos", "Ativos", "% do total", "% acumulado", "Último chamado"],
      filtered.map((row, index) => [
        index + 1,
        row.nome,
        row.telefoneFormatado || "—",
        row.total,
        row.receptivos,
        row.ativos,
        pct(row.percentual, 2),
        pct(row.acumulado, 2),
        formatDateTime(row.ultimo),
      ])
    );

  return (
    <div className="space-y-5">
      <Panel
        title="Top 30 clientes"
        description="Quem mais abriu chamados na base filtrada"
        actions={
          <span className="rounded-full border border-border/70 bg-white/[0.03] px-3 py-1 text-[11px] text-muted-foreground">
            {nf(data.summary.clientes)} clientes únicos
          </span>
        }
      >
        <div className="h-[520px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={top30} layout="vertical" margin={{ top: 0, right: 40, left: 8, bottom: 0 }}>
              <CartesianGrid stroke="rgba(167,139,250,0.1)" horizontal={false} />
              <XAxis type="number" tick={{ fill: "#a09ab8", fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis
                type="category"
                dataKey="nome"
                tick={{ fill: "#d8cff0", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={170}
              />
              <Tooltip
                content={
                  <ChartTooltipContent
                    formatter={value => `${nf(Number(value))} chamados`}
                  />
                }
                cursor={{ fill: "rgba(167,139,250,0.08)" }}
              />
              <Bar dataKey="total" name="Atendimentos" radius={[0, 5, 5, 0]} barSize={14}>
                {top30.map((row, index) => (
                  <Cell
                    key={row.nomeCompleto}
                    fill={index < 3 ? "#e879f9" : index < 10 ? "#a855f7" : "#6d28d9"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel
        title="Ranking completo"
        description="Busque por nome ou telefone · clique na lixeira para excluir o cliente dos relatórios"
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
                placeholder="Buscar cliente ou telefone"
                className="h-8 w-[230px] bg-black/30 pl-8 text-xs"
              />
            </div>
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
              <Th align="center">#</Th>
              <Th>Cliente</Th>
              <Th>Telefone</Th>
              <Th align="right">Atendimentos</Th>
              <Th align="right">Receptivos</Th>
              <Th align="right">Ativos</Th>
              <Th align="right">% do total</Th>
              <Th align="right">% acumulado</Th>
              <Th align="right">Último chamado</Th>
              <Th align="center">Ações</Th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <EmptyRow colSpan={10} message="Nenhum cliente encontrado para a busca." />
            ) : (
              pageRows.map((row, index) => (
                <tr key={row.clientKey} className="transition hover:bg-white/[0.03]">
                  <Td align="center" className="mono text-muted-foreground">
                    {(currentPage - 1) * PAGE_SIZE + index + 1}
                  </Td>
                  <Td className="max-w-[260px] truncate font-medium text-white">{row.nome}</Td>
                  <Td className="mono whitespace-nowrap text-muted-foreground">{row.telefoneFormatado || "—"}</Td>
                  <Td align="right" className="mono font-semibold text-violet-200">{nf(row.total)}</Td>
                  <Td align="right" className="mono">{nf(row.receptivos)}</Td>
                  <Td align="right" className="mono">{nf(row.ativos)}</Td>
                  <Td align="right" className="mono text-muted-foreground">{pct(row.percentual)}</Td>
                  <Td align="right" className="mono text-muted-foreground">{pct(row.acumulado)}</Td>
                  <Td align="right" className="mono text-muted-foreground">{formatDateTime(row.ultimo)}</Td>
                  <Td align="center">
                    <button
                      type="button"
                      onClick={() => setToExclude(row)}
                      title="Excluir cliente dos relatórios"
                      className="rounded-md p-1.5 text-muted-foreground transition hover:bg-destructive/15 hover:text-red-300"
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>

        <div className="flex flex-col items-center justify-between gap-2 border-t border-border/50 px-4 py-3 text-xs text-muted-foreground sm:flex-row">
          <span>
            {nf(filtered.length)} clientes · {pct((filtered.reduce((acc, row) => acc + row.total, 0) / Math.max(1, data.summary.total)) * 100)} dos chamados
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

      <AlertDialog open={Boolean(toExclude)} onOpenChange={open => !open && setToExclude(null)}>
        <AlertDialogContent className="border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{toExclude?.nome}” dos relatórios?</AlertDialogTitle>
            <AlertDialogDescription>
              Os {nf(toExclude?.total ?? 0)} chamados desse cliente deixarão de aparecer em todas as
              análises. Você pode reverter em Configurações → Clientes excluídos.
              {toExclude?.telefoneFormatado
                ? ` O telefone ${toExclude.telefoneFormatado} continuará agrupando variações de nome — para remover todas, exclua pelo telefone.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <button
              type="button"
              onClick={() => {
                if (!toExclude) return;
                if (toExclude.telefone) {
                  addExclusion.mutate({ kind: "phone", value: toExclude.telefone });
                } else {
                  addExclusion.mutate({ kind: "name", value: toExclude.nome });
                }
              }}
              disabled={addExclusion.isPending}
              className="inline-flex h-10 items-center rounded-md bg-destructive px-4 text-sm font-medium text-white transition hover:bg-destructive/90 disabled:opacity-60"
            >
              Excluir cliente
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <p className="text-xs text-muted-foreground">
        A exclusão usa o telefone quando existe (removendo todas as variações de nome ligadas a ele)
        ou o nome completo quando não há telefone. Gerencie a lista em{" "}
        <button type="button" onClick={onGoToSettings} className="text-violet-300 underline-offset-2 hover:underline">
          Configurações
        </button>
        .
      </p>
    </div>
  );
}
