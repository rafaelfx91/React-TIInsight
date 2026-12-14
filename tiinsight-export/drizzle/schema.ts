import {
  datetime,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Tabela de configurações do aplicativo (linha única, id = 1).
 * Guarda credenciais do administrador e o segredo usado para assinar a sessão.
 */
export const appSettings = mysqlTable("app_settings", {
  id: int("id").primaryKey(),
  username: varchar("username", { length: 64 }).notNull().default("admin"),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  passwordSalt: varchar("passwordSalt", { length: 64 }).notNull(),
  sessionSecret: varchar("sessionSecret", { length: 128 }).notNull(),
  /** Incrementado a cada troca de senha para invalidar sessões antigas. */
  passwordVersion: int("passwordVersion").notNull().default(1),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

/**
 * Chamados importados da planilha. Os tempos ficam em segundos para permitir
 * médias e somas diretas no banco.
 */
export const tickets = mysqlTable(
  "tickets",
  {
    id: int("id").autoincrement().primaryKey(),
    importId: int("importId"),
    protocolo: varchar("protocolo", { length: 64 }),
    nome: varchar("nome", { length: 255 }).notNull(),
    nomeNorm: varchar("nomeNorm", { length: 255 }).notNull(),
    numero: varchar("numero", { length: 64 }),
    numeroNorm: varchar("numeroNorm", { length: 32 }).notNull().default(""),
    atendente: varchar("atendente", { length: 128 }),
    tags: varchar("tags", { length: 255 }),
    departamento: varchar("departamento", { length: 128 }),
    conexao: varchar("conexao", { length: 128 }),
    inicio: datetime("inicio", { mode: "string" }),
    encerramento: datetime("encerramento", { mode: "string" }),
    assunto: varchar("assunto", { length: 255 }),
    resumo: text("resumo"),
    tempoTotal: int("tempoTotal"),
    primeiroEspera: int("primeiroEspera"),
    esperaMedia: int("esperaMedia"),
    tipo: varchar("tipo", { length: 16 }),
    transferencias: varchar("transferencias", { length: 64 }),
    deptMaiorEspera: varchar("deptMaiorEspera", { length: 128 }),
    maiorEspera: int("maiorEspera"),
    inicioMaiorEspera: datetime("inicioMaiorEspera", { mode: "string" }),
    fimMaiorEspera: datetime("fimMaiorEspera", { mode: "string" }),
    /** Telefone normalizado quando existe, senão "n:<nome normalizado>". */
    clientKey: varchar("clientKey", { length: 96 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => ({
    inicioIdx: index("tickets_inicio_idx").on(table.inicio),
    clientIdx: index("tickets_client_idx").on(table.clientKey),
    importIdx: index("tickets_import_idx").on(table.importId),
  })
);

/** Lista de exclusão aplicada a todos os relatórios. */
export const exclusions = mysqlTable("exclusions", {
  id: int("id").autoincrement().primaryKey(),
  kind: mysqlEnum("kind", ["name", "phone"]).notNull(),
  /** Valor normalizado usado na comparação (maiúsculas sem acento / apenas dígitos). */
  value: varchar("value", { length: 255 }).notNull(),
  /** Texto original digitado pelo usuário, para exibição. */
  label: varchar("label", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/** Histórico de importações de planilhas. */
export const imports = mysqlTable("imports", {
  id: int("id").autoincrement().primaryKey(),
  fileName: varchar("fileName", { length: 255 }).notNull(),
  rowCount: int("rowCount").notNull().default(0),
  skippedCount: int("skippedCount").notNull().default(0),
  source: varchar("source", { length: 16 }).notNull().default("upload"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Ticket = typeof tickets.$inferSelect;
export type InsertTicket = typeof tickets.$inferInsert;
export type Exclusion = typeof exclusions.$inferSelect;
export type ImportRecord = typeof imports.$inferSelect;
export type AppSettings = typeof appSettings.$inferSelect;
