import { TRPCError } from "@trpc/server";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { appSettings, exclusions, imports, tickets } from "../drizzle/schema";
import {
  clearSessionCookieOptions,
  createSalt,
  createSessionToken,
  getSettings,
  hashPassword,
  invalidateSettingsCache,
  safeEqual,
  SESSION_COOKIE,
  sessionCookieOptions,
  verifyCredentials,
} from "./auth";
import { exclusionFilter, exportTickets, getAttention, getDailyRange, getDashboard, getPeakRange, getRisk, invalidateAnalytics, listTickets } from "./analytics";
import { getDb } from "./db";
import { parseSpreadsheet } from "./import";
import { normalizeName, normalizePhone } from "./normalize";
import {
  assembleUpload,
  createUploadSession,
  finishJob,
  getJob,
  runningJob,
  saveChunk,
  startJob,
  type ImportJob,
} from "./uploadJobs";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";

/* ------------------------------------------------------------------ */
/* Limite simples de tentativas de login (por IP)                      */
/* ------------------------------------------------------------------ */

const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 5 * 60 * 1000;

function checkRateLimit(ip: string): void {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  entry.count += 1;
  if (entry.count > MAX_ATTEMPTS) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
    });
  }
}

function resetRateLimit(ip: string): void {
  attempts.delete(ip);
}

const loginInput = z.object({
  username: z.string().min(1, "Informe o usuário").max(64),
  password: z.string().min(1, "Informe a senha").max(200),
});

const exclusionInput = z.object({
  kind: z.enum(["name", "phone"]),
  value: z.string().min(2, "Informe ao menos 2 caracteres").max(255),
});

const ticketFilters = z.object({
  busca: z.string().max(120).optional(),
  tipo: z.string().max(32).optional(),
  departamento: z.string().max(128).optional(),
  de: z.string().max(10).optional(),
  ate: z.string().max(10).optional(),
  page: z.number().int().min(1).max(10_000).default(1),
  pageSize: z.number().int().min(10).max(100).default(25),
  ordenarPor: z.enum(["inicio", "tempoTotal", "esperaMedia", "nome"]).default("inicio"),
  direcao: z.enum(["asc", "desc"]).default("desc"),
});

const peakRangeInput = z
  .object({
    de: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inicial inválida."),
    ate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data final inválida."),
  })
  .refine(value => value.ate >= value.de, { message: "A data final deve ser igual ou posterior à inicial." });

/* ------------------------------------------------------------------ */
/* Processamento da importação                                         */
/* ------------------------------------------------------------------ */

/**
 * Lê a planilha e grava os chamados em lotes, atualizando o progresso.
 * Em "substituir", grava tudo antes de apagar a base anterior — se algo
 * falhar, os relatórios continuam com os dados antigos intactos.
 */
async function runImport(job: ImportJob, buffer: Buffer): Promise<void> {
  const db = await getDb();
  let importId: number | null = null;

  try {
    if (!db) throw new Error("Banco indisponível.");

    const parsed = parseSpreadsheet(job.fileName, buffer);
    job.total = parsed.rows.length;
    job.skipped = parsed.skipped;
    job.semData = parsed.semData;
    job.detected = parsed.detected;
    job.headers = parsed.headers;

    const [record] = await db
      .insert(imports)
      .values({
        fileName: job.fileName,
        rowCount: 0,
        skippedCount: parsed.skipped,
        source: "upload",
      })
      .$returningId();
    importId = record?.id ?? null;

    if (job.mode === "replace" && !importId) {
      throw new Error("Não foi possível registrar a importação.");
    }

    const withImport = parsed.rows.map(row => ({ ...row, importId }));
    for (let i = 0; i < withImport.length; i += 1000) {
      await db.insert(tickets).values(withImport.slice(i, i + 1000));
      job.processed = Math.min(withImport.length, i + 1000);
      if (importId) {
        await db.execute(sql`UPDATE imports SET rowCount = ${job.processed} WHERE id = ${importId}`);
      }
    }

    if (job.mode === "replace" && importId) {
      await db.execute(sql`DELETE FROM tickets WHERE importId IS NULL OR importId <> ${importId}`);
    }

    job.imported = parsed.rows.length;
    job.status = "done";
    invalidateAnalytics();
  } catch (error) {
    job.status = "error";
    job.message = error instanceof Error ? error.message : "Erro desconhecido ao importar.";
    if (db && importId) {
      try {
        await db.execute(sql`DELETE FROM tickets WHERE importId = ${importId}`);
        await db.execute(sql`DELETE FROM imports WHERE id = ${importId}`);
      } catch {
        /* melhor esforço */
      }
    }
  } finally {
    finishJob(job);
  }
}

/** Converte apenas links do Google Sheets em um endpoint oficial de exportação CSV. */
function googleSheetExportUrl(value: string): { url: string; fileName: string; sheetId: string; gid: string | null } {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error("Informe um link válido do Google Sheets.");
  }

  if (parsed.protocol !== "https:" || parsed.hostname !== "docs.google.com") {
    throw new Error("Por segurança, o link deve ser do domínio docs.google.com.");
  }

  const match = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/);
  if (!match) throw new Error("O link não parece ser de uma planilha do Google Sheets.");

  const gid = parsed.searchParams.get("gid") ?? parsed.hash.match(/gid=(\d+)/)?.[1] ?? null;
  if (gid !== null && !/^\d+$/.test(gid)) throw new Error("A aba da planilha possui um identificador inválido.");

  const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${match[1]}/export`);
  exportUrl.searchParams.set("format", "csv");
  if (gid !== null) exportUrl.searchParams.set("gid", gid);
  return { url: exportUrl.toString(), fileName: `Google Sheets - ${match[1]}.csv`, sheetId: match[1], gid };
}

async function runGoogleSheetImport(job: ImportJob, link: string): Promise<void> {
  try {
    const target = googleSheetExportUrl(link);
    let exportUrl = target.url;
    // Links copiados pelo botão "Compartilhar" geralmente não têm gid. Nesse
    // caso, lê a aba pública ativa no HTML e só então monta a exportação CSV.
    if (!target.gid) {
      const page = await fetch(`https://docs.google.com/spreadsheets/d/${target.sheetId}/edit?usp=sharing`, {
        signal: AbortSignal.timeout(120_000),
      });
      if (!page.ok) throw new Error("Não foi possível acessar a página pública do Google Sheets.");
      const html = await page.text();
      const gid = html.match(/id="(\d+)-grid-container"/)?.[1];
      if (!gid) throw new Error("Não foi possível identificar a aba pública da planilha.");
      const resolved = new URL(target.url);
      resolved.searchParams.set("gid", gid);
      exportUrl = resolved.toString();
    }

    const response = await fetch(exportUrl, { signal: AbortSignal.timeout(120_000) });
    if (!response.ok) {
      throw new Error(
        response.status === 401 || response.status === 403
          ? "O Google Sheets recusou o acesso. Compartilhe a planilha como 'Qualquer pessoa com o link pode ver' e tente novamente."
          : `Não foi possível baixar a planilha do Google Sheets (HTTP ${response.status}).`
      );
    }

    const contentLength = Number(response.headers.get("content-length") ?? 0);
    if (contentLength > 150 * 1024 * 1024) throw new Error("A planilha excede o limite de 150 MB.");
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) throw new Error("A planilha do Google Sheets está vazia.");
    // Quando a permissão falha, o Google pode devolver uma página HTML com HTTP 200.
    const preview = buffer.subarray(0, 200).toString("utf8").trimStart().toLowerCase();
    if (preview.startsWith("<!doctype html") || preview.startsWith("<html")) {
      throw new Error("O Google Sheets não liberou essa planilha. Compartilhe como 'Qualquer pessoa com o link pode ver'.");
    }

    job.fileName = target.fileName;
    await runImport(job, buffer);
  } catch (error) {
    if (job.status === "processing") {
      job.status = "error";
      job.message = error instanceof Error ? error.message : "Não foi possível importar o Google Sheets.";
      finishJob(job);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(({ ctx }) => ctx.user),

    /** Dica de primeiro acesso: só aparece enquanto a senha padrão estiver ativa. */
    status: publicProcedure.query(async () => {
      const settings = await getSettings();
      return {
        isDefaultPassword: safeEqual(
          settings.passwordHash,
          hashPassword("1234", settings.passwordSalt)
        ),
      };
    }),

    login: publicProcedure.input(loginInput).mutation(async ({ ctx, input }) => {
      const ip = ctx.req.ip ?? ctx.req.socket.remoteAddress ?? "desconhecido";
      checkRateLimit(ip);

      const result = await verifyCredentials(input.username, input.password);
      if (!result.ok) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message:
            result.reason === "user"
              ? "Usuário não encontrado."
              : "Senha incorreta. Verifique e tente novamente.",
        });
      }

      const token = await createSessionToken(result.settings.username, result.settings.passwordVersion);
      ctx.res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
      resetRateLimit(ip);
      return { username: result.settings.username };
    }),

    logout: publicProcedure.mutation(({ ctx }) => {
      ctx.res.clearCookie(SESSION_COOKIE, clearSessionCookieOptions());
      return { success: true } as const;
    }),

    changePassword: protectedProcedure
      .input(
        z.object({
          currentPassword: z.string().min(1, "Informe a senha atual"),
          newPassword: z.string().min(4, "A nova senha deve ter ao menos 4 caracteres").max(200),
          confirmPassword: z.string().min(1, "Confirme a nova senha"),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (input.newPassword !== input.confirmPassword) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "As senhas novas não coincidem." });
        }
        if (input.newPassword === input.currentPassword) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "A nova senha precisa ser diferente da atual.",
          });
        }

        const settings = await getSettings(true);
        if (!safeEqual(settings.passwordHash, hashPassword(input.currentPassword, settings.passwordSalt))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A senha atual está incorreta." });
        }

        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco indisponível." });

        const salt = createSalt();
        const version = settings.passwordVersion + 1;
        await db
          .update(appSettings)
          .set({ passwordHash: hashPassword(input.newPassword, salt), passwordSalt: salt, passwordVersion: version })
          .where(eq(appSettings.id, 1));

        invalidateSettingsCache();

        // Renova a sessão atual para não derrubar quem acabou de trocar a senha.
        const token = await createSessionToken(settings.username, version);
        ctx.res.cookie(SESSION_COOKIE, token, sessionCookieOptions());

        return { success: true } as const;
      }),
  }),

  exclusions: router({
    list: protectedProcedure.query(async () => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco indisponível." });
      return db.select().from(exclusions).orderBy(exclusions.kind, exclusions.label);
    }),

    add: protectedProcedure.input(exclusionInput).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco indisponível." });

      const value = input.kind === "phone" ? normalizePhone(input.value) : normalizeName(input.value);
      if (!value) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            input.kind === "phone"
              ? "Informe o telefone com DDD (10 ou 11 dígitos)."
              : "Informe um nome válido.",
        });
      }

      const existing = await db
        .select()
        .from(exclusions)
        .where(sql`${exclusions.kind} = ${input.kind} AND ${exclusions.value} = ${value}`)
        .limit(1);

      if (existing.length) {
        throw new TRPCError({ code: "CONFLICT", message: "Esse cliente já está na lista de exclusão." });
      }

      await db.insert(exclusions).values({
        kind: input.kind,
        value,
        label: input.value.trim(),
      });

      invalidateAnalytics();
      return { success: true } as const;
    }),

    remove: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco indisponível." });
        await db.delete(exclusions).where(eq(exclusions.id, input.id));
        invalidateAnalytics();
        return { success: true } as const;
      }),
  }),

  imports: router({
    list: protectedProcedure.query(async () => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco indisponível." });
      return db.select().from(imports).orderBy(desc(imports.createdAt)).limit(20);
    }),

    startUpload: protectedProcedure.mutation(async () => {
      const emAndamento = runningJob();
      if (emAndamento) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Já existe uma importação em andamento. Aguarde ela terminar.",
        });
      }
      const uploadId = await createUploadSession();
      return { uploadId };
    }),

    uploadChunk: protectedProcedure
      .input(
        z.object({
          uploadId: z.string().length(36),
          index: z.number().int().min(0).max(4999),
          total: z.number().int().min(1).max(5000),
          data: z.string().min(1),
        })
      )
      .mutation(async ({ input }) => {
        try {
          return await saveChunk(input.uploadId, input.index, input.total, Buffer.from(input.data, "base64"));
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "Falha ao receber a parte do arquivo.",
          });
        }
      }),

    /** Junta as partes e dispara a importação em segundo plano. */
    finishUpload: protectedProcedure
      .input(
        z.object({
          uploadId: z.string().length(36),
          fileName: z.string().min(1).max(255),
          total: z.number().int().min(1).max(5000),
          mode: z.enum(["replace", "append"]).default("replace"),
        })
      )
      .mutation(async ({ input }) => {
        let buffer: Buffer;
        try {
          buffer = await assembleUpload(input.uploadId, input.total);
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "Não foi possível montar o arquivo.",
          });
        }
        if (!buffer.length) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Arquivo vazio." });
        }

        let job: ImportJob;
        try {
          job = startJob(input.fileName, input.mode);
        } catch (error) {
          throw new TRPCError({
            code: "CONFLICT",
            message: error instanceof Error ? error.message : "Importação em andamento.",
          });
        }

        void runImport(job, buffer);
        return { jobId: job.id };
      }),

    /** Baixa uma aba pública do Google Sheets e processa em segundo plano. */
    googleSheet: protectedProcedure
      .input(
        z.object({
          url: z.string().url().max(2_000),
          mode: z.enum(["replace", "append"]).default("replace"),
        })
      )
      .mutation(async ({ input }) => {
        if (runningJob()) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Já existe uma importação em andamento. Aguarde ela terminar.",
          });
        }
        const target = googleSheetExportUrl(input.url);
        const job = startJob(target.fileName, input.mode);
        void runGoogleSheetImport(job, input.url);
        return { jobId: job.id };
      }),

    progress: protectedProcedure.input(z.object({ jobId: z.string().min(10) })).query(({ input }) => {
      const job = getJob(input.jobId);
      if (!job) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Importação não encontrada. Se o servidor reiniciou, envie a planilha novamente.",
        });
      }
      return job;
    }),

    /** Envio em uma única requisição — usado por scripts e arquivos pequenos. */
    upload: protectedProcedure
      .input(
        z.object({
          fileName: z.string().min(1).max(255),
          contentBase64: z.string().min(4),
          mode: z.enum(["replace", "append"]).default("replace"),
        })
      )
      .mutation(async ({ input }) => {
        const buffer = Buffer.from(input.contentBase64, "base64");
        if (!buffer.length) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Arquivo vazio." });
        }

        let job: ImportJob;
        try {
          job = startJob(input.fileName, input.mode);
        } catch (error) {
          throw new TRPCError({
            code: "CONFLICT",
            message: error instanceof Error ? error.message : "Importação em andamento.",
          });
        }

        await runImport(job, buffer);

        if (job.status === "error") {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: job.message ?? "Falha ao importar a planilha.",
          });
        }

        return {
          imported: job.imported,
          skipped: job.skipped,
          semData: job.semData,
          detected: job.detected,
          headers: job.headers,
        };
      }),
  }),

  analytics: router({
    dashboard: protectedProcedure.query(() => getDashboard()),

    attention: protectedProcedure.query(() => getAttention()),

    risk: protectedProcedure.query(() => getRisk()),

    peakRange: protectedProcedure.input(peakRangeInput).query(({ input }) => getPeakRange(input)),

    dailyRange: protectedProcedure.input(peakRangeInput).query(({ input }) => getDailyRange(input)),

    tickets: protectedProcedure.input(ticketFilters).query(({ input }) => listTickets(input)),

    export: protectedProcedure
      .input(ticketFilters.omit({ page: true, pageSize: true }))
      .query(({ input }) => exportTickets(input)),

    /** Chamado pelo botão "Atualizar" para descartar o cache de 60s. */
    refresh: protectedProcedure.mutation(() => {
      invalidateAnalytics();
      return { success: true } as const;
    }),
  }),

  meta: router({
    info: protectedProcedure.query(async () => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco indisponível." });

      const visivel = await exclusionFilter();
      const [departments, tipos, latest] = await Promise.all([
        db.execute(
          sql`SELECT DISTINCT t.departamento AS valor FROM tickets t WHERE t.departamento IS NOT NULL AND t.departamento <> '' AND ${visivel} ORDER BY t.departamento`
        ),
        db.execute(
          sql`SELECT DISTINCT t.tipo AS valor FROM tickets t WHERE t.tipo IS NOT NULL AND t.tipo <> '' AND ${visivel} ORDER BY t.tipo`
        ),
        db.select().from(imports).orderBy(desc(imports.createdAt)).limit(1),
      ]);

      const readValues = (result: unknown): string[] => {
        const rows = Array.isArray(result) && Array.isArray(result[0]) ? result[0] : result;
        if (!Array.isArray(rows)) return [];
        return rows.map((row: Record<string, unknown>) => String(row.valor ?? "")).filter(Boolean);
      };

      return {
        departments: readValues(departments),
        tipos: readValues(tipos),
        latestImport: latest[0] ?? null,
      };
    }),
  }),
});

export type AppRouter = typeof appRouter;
