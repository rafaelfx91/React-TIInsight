import * as XLSX from "xlsx";
import type { InsertTicket } from "../drizzle/schema";
import {
  cleanText,
  formatPhone,
  normalizeName,
  normalizePhone,
  normalizeTipo,
  parseDate,
  parseDuration,
} from "./normalize";

export type ParsedSpreadsheet = {
  rows: InsertTicket[];
  skipped: number;
  /** Linhas lidas sem data de início válida — não entram nos relatórios. */
  semData: number;
  headers: string[];
  detected: string[];
};

type Field =
  | "deptMaiorEspera"
  | "inicioMaiorEspera"
  | "fimMaiorEspera"
  | "maiorEspera"
  | "primeiroEspera"
  | "esperaMedia"
  | "tempoTotal"
  | "inicio"
  | "encerramento"
  | "protocolo"
  | "nome"
  | "numero"
  | "atendente"
  | "tags"
  | "departamento"
  | "conexao"
  | "assunto"
  | "resumo"
  | "tipo"
  | "transferencias";

/**
 * Ordem importa: as colunas mais específicas ("departamento com maior tempo de
 * espera") são testadas antes das genéricas ("departamento").
 */
const MATCHERS: { field: Field; pattern: RegExp }[] = [
  { field: "deptMaiorEspera", pattern: /departamento\s*com\s*maior/ },
  { field: "inicioMaiorEspera", pattern: /in.{0,4}cio\s*do\s*maior/ },
  { field: "fimMaiorEspera", pattern: /fim\s*do\s*maior/ },
  { field: "maiorEspera", pattern: /^maior\s*tempo\s*de\s*espera/ },
  { field: "primeiroEspera", pattern: /^1.{0,4}\s*tempo\s*de\s*espera/ },
  { field: "esperaMedia", pattern: /tempo\s*m.{0,4}dio\s*de\s*espera/ },
  { field: "tempoTotal", pattern: /tempo\s*total/ },
  { field: "inicio", pattern: /data\s*de\s*in.{0,4}cio/ },
  { field: "encerramento", pattern: /data\s*de\s*encerramento/ },
  { field: "protocolo", pattern: /protocolo/ },
  { field: "nome", pattern: /^nome$/ },
  { field: "numero", pattern: /n.{0,4}mero|telefone/ },
  { field: "atendente", pattern: /atendente/ },
  { field: "tags", pattern: /^tags?$/ },
  { field: "departamento", pattern: /^departamento/ },
  { field: "conexao", pattern: /conex/ },
  { field: "assunto", pattern: /^assunto/ },
  { field: "resumo", pattern: /resumo/ },
  { field: "tipo", pattern: /^tipo/ },
  { field: "transferencias", pattern: /transfer/ },
];

const FIELD_LABELS: Record<Field, string> = {
  deptMaiorEspera: "Departamento com maior tempo de espera",
  inicioMaiorEspera: "Início do maior tempo de espera",
  fimMaiorEspera: "Fim do maior tempo de espera",
  maiorEspera: "Maior tempo de espera",
  primeiroEspera: "1º tempo de espera",
  esperaMedia: "Tempo médio de espera",
  tempoTotal: "Tempo total de atendimento",
  inicio: "Data de início",
  encerramento: "Data de encerramento",
  protocolo: "Protocolo",
  nome: "Nome",
  numero: "Número",
  atendente: "Atendente",
  tags: "Tags",
  departamento: "Departamento",
  conexao: "Conexão",
  assunto: "Assunto(s)",
  resumo: "Resumo do chamado",
  tipo: "Tipo (Receptivo/Ativo)",
  transferencias: "Transferências",
};

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function decodeBuffer(buffer: Buffer): string {
  const hasBom =
    buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf;
  const body = hasBom ? buffer.subarray(3) : buffer;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(body);
  } catch {
    return new TextDecoder("latin1").decode(body);
  }
}

function readSheet(fileName: string, buffer: Buffer): unknown[][] {
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  let workbook: XLSX.WorkBook;

  if (extension === "csv" || extension === "txt") {
    const text = decodeBuffer(buffer);
    workbook = XLSX.read(text, { type: "string", raw: true, cellDates: false });
  } else {
    workbook = XLSX.read(buffer, { type: "buffer", cellDates: true, raw: false });
  }

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("A planilha não possui nenhuma aba.");
  const sheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    blankrows: false,
    raw: true,
    defval: null,
  });
}

function mapHeaders(headerRow: unknown[]): Partial<Record<Field, number>> {
  const map: Partial<Record<Field, number>> = {};
  headerRow.forEach((cell, index) => {
    const normalized = normalizeHeader(cell);
    if (!normalized) return;
    for (const { field, pattern } of MATCHERS) {
      if (map[field] !== undefined) continue;
      if (pattern.test(normalized)) {
        map[field] = index;
        return;
      }
    }
  });
  return map;
}

function valueAt(row: unknown[], index: number | undefined): unknown {
  if (index === undefined) return null;
  return row[index] ?? null;
}

export function parseSpreadsheet(fileName: string, buffer: Buffer): ParsedSpreadsheet {
  const matrix = readSheet(fileName, buffer);
  if (!matrix.length) throw new Error("A planilha está vazia.");

  // A primeira linha com pelo menos 4 colunas reconhecidas é o cabeçalho.
  let headerIndex = -1;
  let columns: Partial<Record<Field, number>> = {};
  for (let i = 0; i < Math.min(matrix.length, 10); i += 1) {
    const candidate = mapHeaders(matrix[i] ?? []);
    if (Object.keys(candidate).length >= 4) {
      headerIndex = i;
      columns = candidate;
      break;
    }
  }

  if (headerIndex === -1) {
    const firstRow = (matrix[0] ?? []).map(cell => String(cell ?? "")).join(" | ");
    throw new Error(
      `Não foi possível reconhecer as colunas do arquivo. Cabeçalho encontrado: ${firstRow.slice(0, 300)}`
    );
  }

  if (columns.nome === undefined && columns.numero === undefined) {
    throw new Error("A planilha precisa ter pelo menos a coluna Nome ou Número.");
  }

  const headers = (matrix[headerIndex] ?? []).map(cell => String(cell ?? "").trim());
  const rows: InsertTicket[] = [];
  let skipped = 0;
  let semData = 0;

  for (let i = headerIndex + 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    if (!row || row.every(cell => cell === null || cell === undefined || cell === "")) continue;

    const rawName = cleanText(valueAt(row, columns.nome));
    const numeroNorm = normalizePhone(valueAt(row, columns.numero));
    const nomeNorm = normalizeName(rawName ?? "");

    if (!rawName && !numeroNorm) {
      skipped += 1;
      continue;
    }

    const nome = rawName ?? `Cliente ${formatPhone(numeroNorm)}`;
    const clientKey = numeroNorm || `n:${nomeNorm || nome.toUpperCase()}`;

    if (!parseDate(valueAt(row, columns.inicio))) semData += 1;

    rows.push({
      protocolo: cleanText(valueAt(row, columns.protocolo)),
      nome: nome.slice(0, 255),
      nomeNorm: (nomeNorm || nome.toUpperCase()).slice(0, 255),
      numero: cleanText(valueAt(row, columns.numero))?.slice(0, 64) ?? null,
      numeroNorm,
      atendente: cleanText(valueAt(row, columns.atendente))?.slice(0, 128) ?? null,
      tags: cleanText(valueAt(row, columns.tags))?.slice(0, 255) ?? null,
      departamento: cleanText(valueAt(row, columns.departamento))?.slice(0, 128) ?? null,
      conexao: cleanText(valueAt(row, columns.conexao))?.slice(0, 128) ?? null,
      inicio: parseDate(valueAt(row, columns.inicio)),
      encerramento: parseDate(valueAt(row, columns.encerramento)),
      assunto: cleanText(valueAt(row, columns.assunto))?.slice(0, 255) ?? null,
      resumo: cleanText(valueAt(row, columns.resumo)),
      tempoTotal: parseDuration(valueAt(row, columns.tempoTotal)),
      primeiroEspera: parseDuration(valueAt(row, columns.primeiroEspera)),
      esperaMedia: parseDuration(valueAt(row, columns.esperaMedia)),
      tipo: normalizeTipo(valueAt(row, columns.tipo)),
      transferencias: cleanText(valueAt(row, columns.transferencias))?.slice(0, 64) ?? null,
      deptMaiorEspera:
        cleanText(valueAt(row, columns.deptMaiorEspera))?.slice(0, 128) ?? null,
      maiorEspera: parseDuration(valueAt(row, columns.maiorEspera)),
      inicioMaiorEspera: parseDate(valueAt(row, columns.inicioMaiorEspera)),
      fimMaiorEspera: parseDate(valueAt(row, columns.fimMaiorEspera)),
      clientKey: clientKey.slice(0, 96),
    });
  }

  if (!rows.length) {
    throw new Error("Nenhum chamado válido foi encontrado no arquivo.");
  }

  const detected = (Object.keys(columns) as Field[]).map(field => FIELD_LABELS[field]);

  return { rows, skipped, semData, headers, detected };
}
