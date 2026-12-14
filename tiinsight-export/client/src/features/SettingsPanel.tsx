import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/Panel";
import { TableWrap, Td, Th } from "@/components/TableBits";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDate, formatDateTime, nf } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import type { DashboardData } from "@/lib/types";

type UploadResult = {
  imported: number;
  skipped: number;
  semData?: number;
  detected: string[];
  headers: string[];
};

export default function SettingsPanel({ summary }: { summary?: DashboardData["summary"] }) {
  const utils = trpc.useUtils();
  const importsQuery = trpc.imports.list.useQuery();
  const exclusionsQuery = trpc.exclusions.list.useQuery();
  // Mutations declaradas pelo React Query evitam depender de uma propriedade
  // interna/variável (`utils.client`) que pode não existir em todas as versões
  // do adaptador tRPC. Isso é especialmente importante no upload em partes.
  const startUploadMutation = trpc.imports.startUpload.useMutation();
  const uploadChunkMutation = trpc.imports.uploadChunk.useMutation();
  const finishUploadMutation = trpc.imports.finishUpload.useMutation();
  const googleSheetMutation = trpc.imports.googleSheet.useMutation();

  /* ----------------------------- senha ----------------------------- */
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const changePassword = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      toast.success("Senha alterada com sucesso.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordError(null);
    },
    onError: error => setPasswordError(error.message),
  });

  const submitPassword = (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 4) {
      setPasswordError("A nova senha deve ter ao menos 4 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("A confirmação não confere com a nova senha.");
      return;
    }
    changePassword.mutate({ currentPassword, newPassword, confirmPassword });
  };

  /* --------------------------- importação --------------------------- */
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"replace" | "append">("replace");
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [confirmImportSource, setConfirmImportSource] = useState<"file" | "sheet">("file");
  const [sheetUrl, setSheetUrl] = useState("");

  const [importing, setImporting] = useState(false);
  const [progresso, setProgresso] = useState<{ etapa: string; feito: number; total: number } | null>(null);

  const selectFile = (selected: File | null) => {
    if (!selected) return;
    const extension = selected.name.toLowerCase().split(".").pop() ?? "";
    if (!["xlsx", "xls", "csv", "txt"].includes(extension)) {
      toast.error("Formato inválido. Use .xlsx, .xls ou .csv.");
      return;
    }
    if (selected.size > 120 * 1024 * 1024) {
      toast.error("Arquivo acima de 120 MB. Divida a planilha em partes menores.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setResult(null);
    setFile(selected);
  };

  const startUpload = () => {
    if (!file || importing) return;
    if (mode === "replace" && (summary?.totalImportado ?? 0) > 0) {
      setConfirmReplace(true);
      return;
    }
    void sendFile();
  };

  const startGoogleSheetImport = () => {
    if (!sheetUrl.trim() || importing) return;
    if (mode === "replace" && (summary?.totalImportado ?? 0) > 0) {
      setConfirmImportSource("sheet");
      setConfirmReplace(true);
      return;
    }
    void sendGoogleSheet();
  };

  /** Converte um pedaço do arquivo em base64 sem estourar a pilha. */
  const toBase64 = async (blob: Blob): Promise<string> => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      binary += String.fromCharCode(...bytes.subarray(i, i + step));
    }
    return btoa(binary);
  };

  /**
   * Envia a planilha em partes de 3 MB (funciona com arquivos grandes, acima do
   * limite de uma requisição) e acompanha o processamento no servidor.
   */
  const sendFile = async () => {
    const arquivo = file;
    if (!arquivo || importing) return;

    setImporting(true);
    setResult(null);
    try {
      const { uploadId } = await startUploadMutation.mutateAsync();
      const CHUNK = 3 * 1024 * 1024;
      const totalPartes = Math.max(1, Math.ceil(arquivo.size / CHUNK));

      for (let i = 0; i < totalPartes; i++) {
        setProgresso({ etapa: "Enviando planilha", feito: i, total: totalPartes });
        const data = await toBase64(arquivo.slice(i * CHUNK, (i + 1) * CHUNK));
        await uploadChunkMutation.mutateAsync({ uploadId, index: i, total: totalPartes, data });
      }

      setProgresso({ etapa: "Lendo planilha", feito: 0, total: 0 });
      const { jobId } = await finishUploadMutation.mutateAsync({
        uploadId,
        fileName: arquivo.name,
        total: totalPartes,
        mode,
      });

      for (;;) {
        const job = await utils.imports.progress.fetch({ jobId });
        if (job.status === "processing") {
          setProgresso({
            etapa: job.total ? "Gravando chamados" : "Lendo planilha",
            feito: job.processed,
            total: job.total,
          });
          await new Promise(resolve => setTimeout(resolve, 1200));
          continue;
        }
        if (job.status === "error") {
          throw new Error(job.message ?? "Falha ao importar a planilha.");
        }

        setResult({
          imported: job.imported,
          skipped: job.skipped,
          semData: job.semData,
          detected: job.detected,
          headers: job.headers,
        });
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        toast.success(`${nf(job.imported)} chamados importados.`);
        await Promise.all([
          utils.analytics.dashboard.invalidate(),
          utils.meta.info.invalidate(),
          utils.imports.list.invalidate(),
        ]);
        break;
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível importar a planilha.");
    } finally {
      setImporting(false);
      setProgresso(null);
    }
  };

  const sendGoogleSheet = async () => {
    const url = sheetUrl.trim();
    if (!url || importing) return;

    setImporting(true);
    setResult(null);
    try {
      setProgresso({ etapa: "Baixando Google Sheets", feito: 0, total: 0 });
      const { jobId } = await googleSheetMutation.mutateAsync({ url, mode });

      for (;;) {
        const job = await utils.imports.progress.fetch({ jobId });
        if (job.status === "processing") {
          setProgresso({
            etapa: job.total ? "Gravando chamados" : "Lendo planilha",
            feito: job.processed,
            total: job.total,
          });
          await new Promise(resolve => setTimeout(resolve, 1200));
          continue;
        }
        if (job.status === "error") throw new Error(job.message ?? "Falha ao importar o Google Sheets.");

        setResult({
          imported: job.imported,
          skipped: job.skipped,
          semData: job.semData,
          detected: job.detected,
          headers: job.headers,
        });
        setSheetUrl("");
        toast.success(`${nf(job.imported)} chamados importados do Google Sheets.`);
        await Promise.all([
          utils.analytics.dashboard.invalidate(),
          utils.meta.info.invalidate(),
          utils.imports.list.invalidate(),
        ]);
        break;
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível importar o Google Sheets.");
    } finally {
      setImporting(false);
      setProgresso(null);
    }
  };

  /* ---------------------------- exclusões --------------------------- */
  const [exclusionKind, setExclusionKind] = useState<"name" | "phone">("name");
  const [exclusionValue, setExclusionValue] = useState("");

  const addExclusion = trpc.exclusions.add.useMutation({
    onSuccess: async () => {
      toast.success("Cliente adicionado à lista de exclusão.");
      setExclusionValue("");
      await Promise.all([utils.exclusions.list.invalidate(), utils.analytics.dashboard.invalidate()]);
    },
    onError: error => toast.error(error.message),
  });

  const removeExclusion = trpc.exclusions.remove.useMutation({
    onSuccess: async () => {
      toast.success("Exclusão removida. Os chamados voltaram para os relatórios.");
      await Promise.all([utils.exclusions.list.invalidate(), utils.analytics.dashboard.invalidate()]);
    },
    onError: error => toast.error(error.message),
  });

  const latestImport = importsQuery.data?.[0];
  const exclusions = exclusionsQuery.data ?? [];
  const exclusionsByKind = useMemo(
    () => ({
      name: exclusions.filter(item => item.kind === "name"),
      phone: exclusions.filter(item => item.kind === "phone"),
    }),
    [exclusions]
  );

  return (
    <div className="space-y-5">
      <div className="grid gap-4 xl:grid-cols-2">
        {/* Senha */}
        <Panel title="Senha de acesso" description="Altere a senha do administrador do painel">
          <form onSubmit={submitPassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="current" className="text-xs uppercase tracking-wider text-muted-foreground">
                Senha atual
              </Label>
              <Input
                id="current"
                type={showPasswords ? "text" : "password"}
                autoComplete="current-password"
                value={currentPassword}
                onChange={event => setCurrentPassword(event.target.value)}
                className="h-10 bg-black/40"
                placeholder="••••"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="new" className="text-xs uppercase tracking-wider text-muted-foreground">
                  Nova senha
                </Label>
                <Input
                  id="new"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={event => setNewPassword(event.target.value)}
                  className="h-10 bg-black/40"
                  placeholder="mínimo 4 caracteres"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm" className="text-xs uppercase tracking-wider text-muted-foreground">
                  Confirmar nova senha
                </Label>
                <Input
                  id="confirm"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={event => setConfirmPassword(event.target.value)}
                  className="h-10 bg-black/40"
                  placeholder="repita a nova senha"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPasswords(value => !value)}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition hover:text-white"
            >
              {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showPasswords ? "Ocultar senhas" : "Mostrar senhas"}
            </button>

            {passwordError && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-red-200">
                {passwordError}
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] text-muted-foreground">
                Usuário: <span className="mono text-white">admin</span> · ao trocar a senha, outras
                sessões abertas são encerradas.
              </p>
              <Button type="submit" disabled={changePassword.isPending} className="bg-violet-600 hover:bg-violet-500">
                {changePassword.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
                Salvar senha
              </Button>
            </div>
          </form>
        </Panel>

        {/* Base de dados */}
        <Panel
          title="Base de chamados"
          description="Envie a planilha exportada do sistema de atendimento"
          actions={
            latestImport && (
              <span className="rounded-full border border-border/70 bg-white/[0.03] px-3 py-1 text-[11px] text-muted-foreground">
                {nf(summary?.totalImportado ?? 0)} chamados na base
              </span>
            )
          }
        >
          <div className="space-y-4">
            <div
              onDragOver={event => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={event => {
                event.preventDefault();
                setDragging(false);
                selectFile(event.dataTransfer.files?.[0] ?? null);
              }}
              role="button"
              tabIndex={0}
              aria-label="Selecionar planilha de chamados"
              onKeyDown={event => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
                dragging
                  ? "border-violet-400 bg-violet-500/10"
                  : "border-border/80 bg-black/25 hover:border-violet-500/60 hover:bg-violet-500/5"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.txt"
                className="hidden"
                onChange={event => selectFile(event.target.files?.[0] ?? null)}
              />
              {file ? (
                <>
                  <FileSpreadsheet className="h-7 w-7 text-violet-300" />
                  <p className="text-sm font-medium text-white">{file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {file.size < 1024 * 1024
                      ? `${Math.max(1, Math.round(file.size / 1024))} KB`
                      : `${(file.size / 1024 / 1024).toFixed(1)} MB`}{" "}
                    · clique para trocar
                  </p>
                </>
              ) : (
                <>
                  <UploadCloud className="h-7 w-7 text-violet-300" />
                  <p className="text-sm font-medium text-white">Arraste a planilha ou clique para selecionar</p>
                  <p className="text-xs text-muted-foreground">.xlsx, .xls ou .csv com separador ; ou ,</p>
                </>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-violet-500/20 bg-violet-500/[0.06] p-3">
              <Label htmlFor="google-sheet-url" className="flex items-center gap-2 text-xs uppercase tracking-wider text-violet-200">
                <Link2 className="h-3.5 w-3.5" /> Importar por link do Google Sheets
              </Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="google-sheet-url"
                  value={sheetUrl}
                  onChange={event => setSheetUrl(event.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="h-10 flex-1 bg-black/30"
                  disabled={importing}
                />
                <Button
                  type="button"
                  onClick={startGoogleSheetImport}
                  disabled={!sheetUrl.trim() || importing}
                  className="h-10 bg-violet-600 hover:bg-violet-500"
                >
                  <Link2 className="mr-2 h-4 w-4" /> Importar link
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                A planilha precisa estar compartilhada como “Qualquer pessoa com o link pode ver”. O parâmetro <span className="mono">gid</span> do link define a aba importada.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-2">
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">Modo de importação</Label>
                <Select value={mode} onValueChange={value => setMode(value as "replace" | "append")}>
                  <SelectTrigger className="h-10 bg-black/30">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="replace">Substituir a base atual</SelectItem>
                    <SelectItem value="append">Acrescentar aos dados existentes</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={startUpload}
                disabled={!file || importing}
                className="h-10 bg-gradient-to-r from-violet-600 to-purple-700 hover:from-violet-500 hover:to-purple-600"
              >
                {importing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Importando…
                  </>
                ) : (
                  <>
                    <UploadCloud className="mr-2 h-4 w-4" /> Importar planilha
                  </>
                )}
              </Button>
            </div>

            {progresso && (
              <div className="space-y-1.5 rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-2.5 text-xs text-violet-100">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {progresso.etapa}
                    {progresso.total > 0 ? ` · ${nf(progresso.feito)} de ${nf(progresso.total)}` : "…"}
                  </span>
                  <span className="mono">
                    {progresso.total > 0
                      ? `${Math.round((progresso.feito / progresso.total) * 100)}%`
                      : "aguarde"}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-black/40">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all"
                    style={{
                      width:
                        progresso.total > 0
                          ? `${Math.min(100, Math.round((progresso.feito / progresso.total) * 100))}%`
                          : "100%",
                      opacity: progresso.total > 0 ? 1 : 0.4,
                    }}
                  />
                </div>
              </div>
            )}

            {latestImport && (
              <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-black/25 px-3 py-2 text-xs text-muted-foreground">
                <Database className="h-3.5 w-3.5 text-violet-400" />
                Última importação: <span className="text-white">{latestImport.fileName}</span> ·{" "}
                {nf(latestImport.rowCount)} linhas · {formatDateTime(latestImport.createdAt)}
              </div>
            )}

            {result && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-100">
                <p className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4" /> {nf(result.imported)} chamados importados
                  {result.skipped > 0 ? ` · ${nf(result.skipped)} linhas ignoradas` : ""}
                </p>
                <p className="mt-1 text-emerald-200/80">
                  Colunas reconhecidas: {result.detected.join(", ")}
                </p>
                {Boolean(result.semData) && (
                  <p className="mt-1 flex items-start gap-1.5 text-amber-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {nf(result.semData ?? 0)} linha(s) sem data de início válida ficaram fora dos
                    relatórios. Confira o formato da coluna "Data de início" (DD/MM/AAAA).
                  </p>
                )}
              </div>
            )}
          </div>
        </Panel>
      </div>

      {/* Exclusões */}
      <Panel
        title="Clientes excluídos dos relatórios"
        description="Adicione ou remova nomes e telefones — o impacto é imediato em todas as análises"
        actions={
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-full border border-border/70 bg-white/[0.03] px-2.5 py-1 text-muted-foreground">
              {nf(summary?.removidos ?? 0)} chamados removidos
            </span>
            <span className="rounded-full border border-border/70 bg-white/[0.03] px-2.5 py-1 text-muted-foreground">
              {nf(summary?.clientesRemovidos ?? 0)} clientes a menos
            </span>
          </div>
        }
      >
        <div className="space-y-4">
          <form
            onSubmit={event => {
              event.preventDefault();
              if (exclusionValue.trim().length < 2) {
                toast.error("Informe ao menos 2 caracteres.");
                return;
              }
              addExclusion.mutate({ kind: exclusionKind, value: exclusionValue.trim() });
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <Select value={exclusionKind} onValueChange={value => setExclusionKind(value as "name" | "phone")}>
              <SelectTrigger className="h-10 w-full bg-black/30 sm:w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name">Por nome</SelectItem>
                <SelectItem value="phone">Por telefone</SelectItem>
              </SelectContent>
            </Select>
            <Input
              value={exclusionValue}
              onChange={event => setExclusionValue(event.target.value)}
              placeholder={exclusionKind === "name" ? "Ex.: Elisabeth | Cantina SENAI" : "Ex.: (11) 99970-0090"}
              className="h-10 flex-1 bg-black/30"
            />
            <Button type="submit" disabled={addExclusion.isPending} className="h-10 bg-violet-600 hover:bg-violet-500">
              <Plus className="mr-2 h-4 w-4" /> Adicionar
            </Button>
          </form>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            A comparação por nome ignora acentos, maiúsculas e pontuação e remove qualquer chamado que
            contenha o texto informado. A exclusão por telefone remove todas as variações de nome
            agrupadas naquele número.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {(["name", "phone"] as const).map(kind => (
              <div key={kind} className="rounded-xl border border-border/60 bg-black/20 p-3">
                <p className="mb-2 text-[11px] uppercase tracking-wider text-muted-foreground">
                  {kind === "name" ? `Por nome (${exclusionsByKind.name.length})` : `Por telefone (${exclusionsByKind.phone.length})`}
                </p>
                <div className="flex flex-wrap gap-2">
                  {exclusionsByKind[kind].length === 0 && (
                    <span className="text-xs text-muted-foreground">Nenhum item nesta lista.</span>
                  )}
                  {exclusionsByKind[kind].map(item => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/25 bg-violet-500/10 py-1 pl-3 pr-1.5 text-xs text-violet-100"
                    >
                      {item.label}
                      <button
                        type="button"
                        onClick={() => removeExclusion.mutate({ id: item.id })}
                        disabled={removeExclusion.isPending}
                        className="rounded-full p-0.5 text-violet-200/70 transition hover:bg-white/10 hover:text-white"
                        title="Remover exclusão"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      {/* Histórico */}
      <Panel title="Histórico de importações" description="Últimas planilhas processadas" bodyClassName="px-0 py-0">
        <TableWrap className="rounded-none border-0">
          <thead>
            <tr>
              <Th>Arquivo</Th>
              <Th>Origem</Th>
              <Th align="right">Linhas</Th>
              <Th align="right">Ignoradas</Th>
              <Th align="right">Data</Th>
            </tr>
          </thead>
          <tbody>
            {(importsQuery.data ?? []).length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-sm text-muted-foreground">
                  Nenhuma importação registrada.
                </td>
              </tr>
            ) : (
              (importsQuery.data ?? []).map(item => (
                <tr key={item.id} className="transition hover:bg-white/[0.03]">
                  <Td className="font-medium text-white">{item.fileName}</Td>
                  <Td>
                    <span
                      className={
                        item.source === "demo"
                          ? "rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200"
                          : "rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-200"
                      }
                    >
                      {item.source === "demo" ? "Demonstração" : "Upload"}
                    </span>
                  </Td>
                  <Td align="right" className="mono">{nf(item.rowCount)}</Td>
                  <Td align="right" className="mono text-muted-foreground">{nf(item.skippedCount)}</Td>
                  <Td align="right" className="mono text-muted-foreground">{formatDate(item.createdAt)}</Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>
      </Panel>

      <AlertDialog open={confirmReplace} onOpenChange={setConfirmReplace}>
        <AlertDialogContent className="border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-400" /> Substituir a base atual?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Os {nf(summary?.totalImportado ?? 0)} chamados existentes serão apagados e substituídos pelo
              conteúdo de <strong className="text-white">{confirmImportSource === "sheet" ? "Google Sheets" : file?.name}</strong>. A lista de exclusão e a
              senha são preservadas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmReplace(false);
                if (confirmImportSource === "sheet") void sendGoogleSheet();
                else void sendFile();
              }}
              className="bg-violet-600 hover:bg-violet-500"
            >
              Substituir e importar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
