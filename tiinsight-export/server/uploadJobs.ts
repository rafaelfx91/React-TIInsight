import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/**
 * Upload em partes para planilhas grandes.
 *
 * O navegador envia o arquivo em blocos de poucos MB (evita limites de tamanho
 * de requisição do servidor e de proxies) e o processamento roda em segundo
 * plano, com progresso consultado por polling.
 */

const ROOT = path.join(os.tmpdir(), "tiinsight-uploads");
const MAX_FILE_BYTES = 150 * 1024 * 1024;
const MAX_AGE_MS = 1000 * 60 * 60 * 2;

export type ImportJob = {
  id: string;
  status: "processing" | "done" | "error";
  fileName: string;
  mode: "replace" | "append";
  /** Linhas já gravadas no banco. */
  processed: number;
  /** Total de linhas válidas na planilha (0 enquanto ainda está lendo). */
  total: number;
  imported: number;
  skipped: number;
  semData: number;
  detected: string[];
  headers: string[];
  message?: string;
  startedAt: number;
  finishedAt?: number;
};

const jobs = new Map<string, ImportJob>();
let runningJobId: string | null = null;

function isUploadId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
}

function sessionDir(uploadId: string): string {
  if (!isUploadId(uploadId)) throw new Error("Identificador de upload inválido.");
  return path.join(ROOT, uploadId);
}

/** Remove sobras de uploads antigos (servidor reiniciado no meio do envio). */
export async function cleanupUploads(): Promise<void> {
  try {
    await fs.rm(ROOT, { recursive: true, force: true });
  } catch {
    /* ignora */
  }
  await fs.mkdir(ROOT, { recursive: true });
}

export async function createUploadSession(): Promise<string> {
  const uploadId = randomUUID();
  await fs.mkdir(sessionDir(uploadId), { recursive: true });
  return uploadId;
}

export async function saveChunk(
  uploadId: string,
  index: number,
  total: number,
  data: Buffer
): Promise<{ received: number; total: number }> {
  if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || total > 5000) {
    throw new Error("Numeração de partes inválida.");
  }
  if (index < 0 || index >= total) throw new Error("Parte fora da faixa esperada.");

  const dir = sessionDir(uploadId);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, `${String(index).padStart(4, "0")}.part`), data);
  const received = (await fs.readdir(dir)).filter(name => name.endsWith(".part")).length;
  return { received, total };
}

/** Junta as partes na ordem e confere se nada faltou. */
export async function assembleUpload(uploadId: string, expectedParts: number): Promise<Buffer> {
  const dir = sessionDir(uploadId);
  let names: string[];
  try {
    names = (await fs.readdir(dir)).filter(name => name.endsWith(".part")).sort();
  } catch {
    throw new Error("Envio não encontrado ou expirado. Selecione a planilha novamente.");
  }
  if (names.length !== expectedParts) {
    throw new Error(`Envio incompleto (${names.length} de ${expectedParts} partes recebidas).`);
  }

  const buffers = await Promise.all(names.map(name => fs.readFile(path.join(dir, name))));
  const total = buffers.reduce((acc, item) => acc + item.length, 0);
  if (total > MAX_FILE_BYTES) {
    await fs.rm(dir, { recursive: true, force: true });
    throw new Error("Arquivo acima de 150 MB. Divida a planilha em partes.");
  }
  const merged = Buffer.concat(buffers, total);
  await fs.rm(dir, { recursive: true, force: true });
  return merged;
}

export function runningJob(): ImportJob | null {
  if (!runningJobId) return null;
  return jobs.get(runningJobId) ?? null;
}

export function startJob(fileName: string, mode: "replace" | "append"): ImportJob {
  if (runningJob()) {
    throw new Error("Já existe uma importação em andamento. Aguarde ela terminar.");
  }
  const job: ImportJob = {
    id: randomUUID(),
    status: "processing",
    fileName,
    mode,
    processed: 0,
    total: 0,
    imported: 0,
    skipped: 0,
    semData: 0,
    detected: [],
    headers: [],
    startedAt: Date.now(),
  };
  jobs.set(job.id, job);
  runningJobId = job.id;
  pruneJobs();
  return job;
}

export function finishJob(job: ImportJob): void {
  job.finishedAt = Date.now();
  if (runningJobId === job.id) runningJobId = null;
}

export function getJob(jobId: string): ImportJob | undefined {
  return jobs.get(jobId);
}

function pruneJobs(): void {
  const limit = Date.now() - MAX_AGE_MS;
  for (const [id, job] of jobs) {
    if (job.status !== "processing" && (job.finishedAt ?? job.startedAt) < limit) jobs.delete(id);
  }
}
