import { useEffect, useMemo, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { Download, FilterX, Search } from "lucide-react";
import { Panel } from "@/components/Panel";
import { EmptyRow, SortableTh, TableWrap, Td, Th } from "@/components/TableBits";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadCsv, duration, formatDateTime, nf } from "@/lib/format";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { TicketItem } from "@/lib/types";

type SortKey = "inicio" | "tempoTotal" | "esperaMedia" | "nome";

const PAGE_SIZE = 25;

export default function Tickets({ departments, tipos }: { departments: string[]; tipos: string[] }) {
  const [buscaInput, setBuscaInput] = useState("");
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState("todos");
  const [departamento, setDepartamento] = useState("todos");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<SortKey>("inicio");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const [selected, setSelected] = useState<TicketItem | null>(null);
  const [exporting, setExporting] = useState(false);
  const utils = trpc.useUtils();

  useEffect(() => {
    const timer = setTimeout(() => {
      setBusca(buscaInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [buscaInput]);

  const query = trpc.analytics.tickets.useQuery(
    {
      busca: busca || undefined,
      tipo: tipo === "todos" ? undefined : tipo,
      departamento: departamento === "todos" ? undefined : departamento,
      de: de || undefined,
      ate: ate || undefined,
      page,
      pageSize: PAGE_SIZE,
      ordenarPor: sortKey,
      direcao: direction,
    },
    { placeholderData: keepPreviousData }
  );

  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setDirection(current => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setDirection("desc");
    }
    setPage(1);
  };

  const clearFilters = () => {
    setBuscaInput("");
    setBusca("");
    setTipo("todos");
    setDepartamento("todos");
    setDe("");
    setAte("");
    setPage(1);
  };

  const activeFilters = useMemo(
    () => [busca, tipo !== "todos", departamento !== "todos", de, ate].filter(Boolean).length,
    [busca, tipo, departamento, de, ate]
  );

  const CSV_HEADERS = [
    "Protocolo",
    "Cliente",
    "Telefone",
    "Atendente",
    "Departamento",
    "Conexão",
    "Início",
    "Encerramento",
    "Assunto",
    "Tempo total",
    "1º espera",
    "Espera média",
    "Tipo",
    "Transferências",
    "Depto maior espera",
    "Maior espera",
  ];

  const toCsvRow = (row: TicketItem) => [
    row.protocolo ?? "",
    row.nome,
    row.numero,
    row.atendente ?? "",
    row.departamento ?? "",
    row.conexao ?? "",
    formatDateTime(row.inicio),
    row.encerramento ? formatDateTime(row.encerramento) : "",
    row.assunto ?? "",
    duration(row.tempoTotal),
    duration(row.primeiroEspera),
    duration(row.esperaMedia),
    row.tipo ?? "",
    row.transferencias ?? "",
    row.deptMaiorEspera ?? "",
    duration(row.maiorEspera),
  ];

  const exportPageCsv = () => downloadCsv("chamados.csv", CSV_HEADERS, rows.map(toCsvRow));

  /** Baixa todos os chamados que atendem aos filtros (até 50 mil linhas). */
  const exportAllCsv = async () => {
    setExporting(true);
    try {
      const result = await utils.analytics.export.fetch({
        busca: busca || undefined,
        tipo: tipo === "todos" ? undefined : tipo,
        departamento: departamento === "todos" ? undefined : departamento,
        de: de || undefined,
        ate: ate || undefined,
        ordenarPor: sortKey,
        direcao: direction,
      });
      downloadCsv("chamados-filtro-completo.csv", CSV_HEADERS, result.rows.map(toCsvRow));
      toast.success(
        result.truncated
          ? `Exportados ${nf(result.rows.length)} de ${nf(result.total)} chamados (limite de 50 mil).`
          : `${nf(result.rows.length)} chamados exportados.`
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao exportar.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <Panel
        title="Filtros"
        description={`${nf(total)} chamados encontrados${activeFilters ? ` · ${activeFilters} filtro(s) ativo(s)` : ""}`}
        actions={
          <Button variant="ghost" size="sm" onClick={clearFilters} className="text-muted-foreground hover:text-white">
            <FilterX className="mr-2 h-4 w-4" /> Limpar
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={buscaInput}
              onChange={event => setBuscaInput(event.target.value)}
              placeholder="Buscar cliente, telefone, protocolo ou assunto"
              className="h-9 bg-black/30 pl-9 text-sm"
            />
          </div>
          <Select value={tipo} onValueChange={value => { setTipo(value); setPage(1); }}>
            <SelectTrigger className="h-9 bg-black/30 text-sm">
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os tipos</SelectItem>
              {tipos.map(value => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={departamento} onValueChange={value => { setDepartamento(value); setPage(1); }}>
            <SelectTrigger className="h-9 bg-black/30 text-sm">
              <SelectValue placeholder="Departamento" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os departamentos</SelectItem>
              {departments.map(value => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={de}
              onChange={event => { setDe(event.target.value); setPage(1); }}
              className="h-9 bg-black/30 text-xs"
              aria-label="Data inicial"
            />
            <span className="text-xs text-muted-foreground">até</span>
            <Input
              type="date"
              value={ate}
              onChange={event => { setAte(event.target.value); setPage(1); }}
              className="h-9 bg-black/30 text-xs"
              aria-label="Data final"
            />
          </div>
        </div>
      </Panel>

      <Panel
        title="Chamados"
        description="Clique em um registro para ver o resumo completo"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={exportPageCsv}
              disabled={!rows.length}
              className="border-border/80"
            >
              <Download className="mr-2 h-4 w-4" /> Exportar página
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={exportAllCsv}
              disabled={!total || exporting}
              className="border-violet-500/40 bg-violet-500/10 text-violet-100 hover:bg-violet-500/20"
              title="Baixa todos os chamados que atendem aos filtros"
            >
              <Download className={cn("mr-2 h-4 w-4", exporting && "animate-bounce")} />
              Exportar filtro ({nf(total)})
            </Button>
          </div>
        }
        bodyClassName="px-0 py-0"
      >
        <TableWrap className="rounded-none border-0">
          <thead>
            <tr>
              <Th>Protocolo</Th>
              <SortableTh label="Cliente" active={sortKey === "nome"} direction={direction} onClick={() => handleSort("nome")} />
              <Th>Telefone</Th>
              <Th>Atendente</Th>
              <Th>Departamento</Th>
              <SortableTh label="Início" active={sortKey === "inicio"} direction={direction} onClick={() => handleSort("inicio")} />
              <SortableTh label="Tempo total" active={sortKey === "tempoTotal"} direction={direction} onClick={() => handleSort("tempoTotal")} align="right" />
              <SortableTh label="Espera média" active={sortKey === "esperaMedia"} direction={direction} onClick={() => handleSort("esperaMedia")} align="right" />
              <Th align="center">Tipo</Th>
            </tr>
          </thead>
          <tbody>
            {query.isLoading ? (
              <EmptyRow colSpan={9} message="Carregando chamados…" />
            ) : rows.length === 0 ? (
              <EmptyRow colSpan={9} message="Nenhum chamado encontrado com esses filtros." />
            ) : (
              rows.map(row => (
                <tr
                  key={row.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelected(row)}
                  onKeyDown={event => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelected(row);
                    }
                  }}
                  className="cursor-pointer transition hover:bg-white/[0.04] focus:bg-white/[0.06] focus:outline-none"
                >
                  <Td className="mono text-[11px] text-muted-foreground">{row.protocolo ?? "—"}</Td>
                  <Td className="max-w-[220px] truncate font-medium text-white">{row.nome}</Td>
                  <Td className="mono whitespace-nowrap text-muted-foreground">{row.numero || "—"}</Td>
                  <Td className="text-muted-foreground">{row.atendente ?? "—"}</Td>
                  <Td className="text-muted-foreground">{row.departamento ?? "—"}</Td>
                  <Td className="mono whitespace-nowrap text-muted-foreground">{formatDateTime(row.inicio)}</Td>
                  <Td align="right" className="mono">{duration(row.tempoTotal)}</Td>
                  <Td align="right" className="mono text-violet-200">{duration(row.esperaMedia)}</Td>
                  <Td align="center">
                    <span
                      className={
                        row.tipo === "Ativo"
                          ? "rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-200"
                          : "rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] text-violet-200"
                      }
                    >
                      {row.tipo ?? "—"}
                    </span>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>

        <div className="flex flex-col items-center justify-between gap-2 border-t border-border/50 px-4 py-3 text-xs text-muted-foreground sm:flex-row">
          <span>
            Página {page} de {pageCount} · {nf(total)} chamados
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage(value => Math.max(1, value - 1))}
              disabled={page <= 1}
              className="rounded-md border border-border/80 px-2.5 py-1 transition enabled:hover:text-white disabled:opacity-40"
            >
              Anterior
            </button>
            <button
              type="button"
              onClick={() => setPage(value => Math.min(pageCount, value + 1))}
              disabled={page >= pageCount}
              className="rounded-md border border-border/80 px-2.5 py-1 transition enabled:hover:text-white disabled:opacity-40"
            >
              Próxima
            </button>
          </div>
        </div>
      </Panel>

      <Dialog open={Boolean(selected)} onOpenChange={open => !open && setSelected(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto border-border bg-card sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-white">{selected?.nome}</DialogTitle>
            <DialogDescription>
              Protocolo {selected?.protocolo ?? "—"} · {formatDateTime(selected?.inicio)}
            </DialogDescription>
          </DialogHeader>

          {selected && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Detail label="Telefone" value={selected.numero || "—"} mono />
                <Detail label="Atendente" value={selected.atendente ?? "—"} />
                <Detail label="Departamento" value={selected.departamento ?? "—"} />
                <Detail label="Conexão" value={selected.conexao ?? "—"} />
                <Detail label="Tipo" value={selected.tipo ?? "—"} />
                <Detail label="Transferências" value={selected.transferencias ?? "—"} />
                <Detail label="Tempo total" value={duration(selected.tempoTotal)} mono />
                <Detail label="1º espera" value={duration(selected.primeiroEspera)} mono />
                <Detail label="Espera média" value={duration(selected.esperaMedia)} mono />
                <Detail label="Maior espera" value={duration(selected.maiorEspera)} mono />
                <Detail label="Depto. maior espera" value={selected.deptMaiorEspera ?? "—"} />
                <Detail label="Encerramento" value={selected.encerramento ? formatDateTime(selected.encerramento) : "Em aberto"} mono />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Assunto</p>
                <p className="mt-1 text-sm text-white">{selected.assunto ?? "Sem assunto"}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Resumo do chamado</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                  {selected.resumo ?? "Sem resumo registrado."}
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-lg border border-border/60 bg-black/25 px-3 py-2">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={mono ? "mono mt-0.5 text-sm text-white" : "mt-0.5 text-sm text-white"}>{value}</p>
    </div>
  );
}
