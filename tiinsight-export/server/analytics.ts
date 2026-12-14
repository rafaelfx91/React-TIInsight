import { sql, type SQL } from "drizzle-orm";
import { getDb } from "./db";
import { formatPhone, normalizeName } from "./normalize";

/* ------------------------------------------------------------------ */
/* Tipos do painel                                                     */
/* ------------------------------------------------------------------ */

export type Summary = {
  total: number;
  clientes: number;
  receptivos: number;
  ativos: number;
  outrosTipos: number;
  tempoMedioAtendimento: number | null;
  espera1Media: number | null;
  esperaMedia: number | null;
  esperaTotal: number;
  comTransferencia: number;
  primeiroChamado: string | null;
  ultimoChamado: string | null;
  meses: number;
  dias: number;
  totalImportado: number;
  removidos: number;
  clientesRemovidos: number;
  faixaMaiorEspera: number | null;
};

export type MonthlyRow = {
  periodo: string;
  rotulo: string;
  total: number;
  clientes: number;
  receptivos: number;
  ativos: number;
  tempoMedio: number | null;
};

export type HourRow = {
  periodo: string;
  hora: number;
  faixa: string;
  total: number;
  clientes: number;
  receptivos: number;
  ativos: number;
};

export type HourRankingRow = HourRow & { ranking: number; percentual: number };

export type DailyRow = {
  dia: string;
  total: number;
  clientes: number;
  receptivos: number;
  ativos: number;
};

export type WeekdayRow = {
  dow: number;
  diaSemana: string;
  dias: number;
  total: number;
  clientes: number;
  mediaChamados: number;
  mediaClientes: number;
  pico: number;
};

export type MatrixRow = { dow: number; hora: number; total: number; clientes: number };

export type ClientRow = {
  clientKey: string;
  nome: string;
  telefone: string;
  telefoneFormatado: string;
  total: number;
  receptivos: number;
  ativos: number;
  tempoMedio: number | null;
  esperaMedia: number | null;
  ultimo: string | null;
  percentual: number;
  acumulado: number;
  posicao: number;
};

export type TopRow = {
  periodo: string;
  clientKey: string;
  nome: string;
  telefone: string;
  total: number;
  percentual: number;
};

export type GroupStatRow = {
  chave: string;
  total: number;
  tempoMedio: number | null;
  espera1Media: number | null;
  esperaMedia: number | null;
  maiorEspera: number | null;
  comTransferencia: number;
};

export type WaitDeptRow = {
  departamento: string;
  ocorrencias: number;
  esperaMedia: number | null;
  esperaMaxima: number | null;
};

export type DashboardData = {
  generatedAt: string;
  summary: Summary;
  monthly: MonthlyRow[];
  hourlyByMonth: HourRankingRow[];
  daily: DailyRow[];
  weekday: WeekdayRow[];
  matrix: MatrixRow[];
  clients: ClientRow[];
  topMonth: TopRow[];
  topWeek: TopRow[];
  topDay: TopRow[];
  byDepartment: GroupStatRow[];
  byAgent: GroupStatRow[];
  byTipo: GroupStatRow[];
  byAssunto: GroupStatRow[];
  waitByDept: WaitDeptRow[];
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Monta o filtro de exclusão a partir da lista cadastrada (poucos itens). */
export async function exclusionFilter(): Promise<SQL> {
  const rows = await query<{ kind: string; value: string }>(
    sql`SELECT kind, value FROM exclusions`
  );
  if (!rows.length) return sql`1 = 1`;
  const parts = rows.map(row =>
    row.kind === "phone"
      ? sql`(t.numeroNorm <> '' AND t.numeroNorm = ${row.value})`
      : sql`t.nomeNorm LIKE ${`%${row.value}%`}`
  );
  return sql`NOT (${sql.join(parts, sql` OR `)})`;
}

const WEEKDAY_LABELS = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

function hourLabel(hour: number): string {
  const next = (hour + 1) % 24;
  return `${String(hour).padStart(2, "0")}h às ${String(next).padStart(2, "0")}h`;
}

export function monthLabel(periodo: string): string {
  const [year, month] = periodo.split("-");
  return `${month}/${year}`;
}

async function query<T>(statement: SQL): Promise<T[]> {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível.");
  const result = (await db.execute(statement)) as unknown;
  const rows = Array.isArray(result) ? (result[0] as unknown) : result;
  return (rows ?? []) as T[];
}

const num = (value: unknown): number => {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const numOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const text = (value: unknown): string => (value === null || value === undefined ? "" : String(value));

/* ------------------------------------------------------------------ */
/* Cache                                                               */
/* ------------------------------------------------------------------ */

let analyticsVersion = Date.now();
let cache: { version: number; at: number; data: DashboardData } | null = null;

export function invalidateAnalytics(): void {
  analyticsVersion = Date.now();
  cache = null;
}

/* ------------------------------------------------------------------ */
/* Carga principal                                                     */
/* ------------------------------------------------------------------ */

export async function getDashboard(): Promise<DashboardData> {
  if (cache && cache.version === analyticsVersion && Date.now() - cache.at < 60_000) {
    return cache.data;
  }

  const excluded = await exclusionFilter();
  const baseWhere = sql`t.inicio IS NOT NULL AND ${excluded}`;

  const [
    summaryRows,
    totalsRows,
    rawTotalsRows,
    monthlyRows,
    hourlyRows,
    dailyRows,
    matrixRows,
    clientRows,
    topMonthRows,
    topWeekRows,
    topDayRows,
    weekTotalsRows,
    departmentRows,
    agentRows,
    tipoRows,
    assuntoRows,
    waitDeptRows,
  ] = await Promise.all([
    query<Record<string, unknown>>(sql`
      SELECT COUNT(*) AS total,
             COUNT(DISTINCT t.clientKey) AS clientes,
             SUM(CASE WHEN t.tipo = 'Receptivo' THEN 1 ELSE 0 END) AS receptivos,
             SUM(CASE WHEN t.tipo = 'Ativo' THEN 1 ELSE 0 END) AS ativos,
             SUM(CASE WHEN t.tipo NOT IN ('Receptivo','Ativo') THEN 1 ELSE 0 END) AS outros,
             AVG(t.tempoTotal) AS tempoMedio,
             AVG(t.primeiroEspera) AS espera1,
             AVG(t.esperaMedia) AS esperaMedia,
             SUM(COALESCE(t.maiorEspera, 0)) AS esperaTotal,
             SUM(CASE WHEN t.transferencias IS NOT NULL AND t.transferencias <> '' THEN 1 ELSE 0 END) AS comTransferencia,
             MIN(t.inicio) AS primeiro,
             MAX(t.inicio) AS ultimo,
             COUNT(DISTINCT DATE_FORMAT(t.inicio, '%Y-%m')) AS meses,
             COUNT(DISTINCT DATE_FORMAT(t.inicio, '%Y-%m-%d')) AS dias
      FROM tickets t
      WHERE ${baseWhere}
    `),
    query<Record<string, unknown>>(sql`
      SELECT COUNT(*) AS total, COUNT(DISTINCT t.clientKey) AS clientes, MAX(COALESCE(t.maiorEspera, 0)) AS maior
      FROM tickets t
      WHERE ${baseWhere}
    `),
    query<Record<string, unknown>>(sql`
      SELECT COUNT(*) AS total, COUNT(DISTINCT t.clientKey) AS clientes
      FROM tickets t
    `),
    query<Record<string, unknown>>(sql`
      SELECT DATE_FORMAT(t.inicio, '%Y-%m') AS periodo,
             COUNT(*) AS total,
             COUNT(DISTINCT t.clientKey) AS clientes,
             SUM(CASE WHEN t.tipo = 'Receptivo' THEN 1 ELSE 0 END) AS receptivos,
             SUM(CASE WHEN t.tipo = 'Ativo' THEN 1 ELSE 0 END) AS ativos,
             AVG(t.tempoTotal) AS tempoMedio
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY DATE_FORMAT(t.inicio, '%Y-%m')
      ORDER BY periodo
    `),
    query<Record<string, unknown>>(sql`
      SELECT DATE_FORMAT(t.inicio, '%Y-%m') AS periodo,
             HOUR(t.inicio) AS hora,
             COUNT(*) AS total,
             COUNT(DISTINCT t.clientKey) AS clientes,
             SUM(CASE WHEN t.tipo = 'Receptivo' THEN 1 ELSE 0 END) AS receptivos,
             SUM(CASE WHEN t.tipo = 'Ativo' THEN 1 ELSE 0 END) AS ativos
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY DATE_FORMAT(t.inicio, '%Y-%m'), HOUR(t.inicio)
    `),
    query<Record<string, unknown>>(sql`
      SELECT DATE_FORMAT(t.inicio, '%Y-%m-%d') AS dia,
             COUNT(*) AS total,
             COUNT(DISTINCT t.clientKey) AS clientes,
             SUM(CASE WHEN t.tipo = 'Receptivo' THEN 1 ELSE 0 END) AS receptivos,
             SUM(CASE WHEN t.tipo = 'Ativo' THEN 1 ELSE 0 END) AS ativos
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY DATE_FORMAT(t.inicio, '%Y-%m-%d')
      ORDER BY dia
    `),
    query<Record<string, unknown>>(sql`
      SELECT WEEKDAY(t.inicio) AS dow,
             HOUR(t.inicio) AS hora,
             COUNT(*) AS total,
             COUNT(DISTINCT t.clientKey) AS clientes
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY WEEKDAY(t.inicio), HOUR(t.inicio)
    `),
    query<Record<string, unknown>>(sql`
      SELECT t.clientKey,
             SUBSTRING_INDEX(GROUP_CONCAT(t.nome ORDER BY t.inicio DESC SEPARATOR '||'), '||', 1) AS nome,
             SUBSTRING_INDEX(GROUP_CONCAT(COALESCE(t.numero, '') ORDER BY t.inicio DESC SEPARATOR '||'), '||', 1) AS numero,
             COUNT(*) AS total,
             SUM(CASE WHEN t.tipo = 'Receptivo' THEN 1 ELSE 0 END) AS receptivos,
             SUM(CASE WHEN t.tipo = 'Ativo' THEN 1 ELSE 0 END) AS ativos,
             AVG(t.tempoTotal) AS tempoMedio,
             AVG(t.esperaMedia) AS esperaMedia,
             MAX(t.inicio) AS ultimo
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY t.clientKey
      ORDER BY total DESC
    `),
    query<Record<string, unknown>>(sql`
      SELECT * FROM (
        SELECT periodo, clientKey, nome, numero, total,
               ROW_NUMBER() OVER (PARTITION BY periodo ORDER BY total DESC) AS posicao
        FROM (
          SELECT DATE_FORMAT(t.inicio, '%Y-%m') AS periodo,
                 t.clientKey,
                 SUBSTRING_INDEX(GROUP_CONCAT(t.nome ORDER BY t.inicio DESC SEPARATOR '||'), '||', 1) AS nome,
                 SUBSTRING_INDEX(GROUP_CONCAT(COALESCE(t.numero, '') ORDER BY t.inicio DESC SEPARATOR '||'), '||', 1) AS numero,
                 COUNT(*) AS total
          FROM tickets t
          WHERE ${baseWhere}
          GROUP BY DATE_FORMAT(t.inicio, '%Y-%m'), t.clientKey
        ) agg
      ) ranked
      WHERE posicao <= 20
      ORDER BY periodo, posicao
    `),
    query<Record<string, unknown>>(sql`
      SELECT * FROM (
        SELECT periodo, clientKey, nome, numero, total,
               ROW_NUMBER() OVER (PARTITION BY periodo ORDER BY total DESC) AS posicao
        FROM (
          SELECT DATE_FORMAT(DATE_SUB(DATE(t.inicio), INTERVAL WEEKDAY(t.inicio) DAY), '%Y-%m-%d') AS periodo,
                 t.clientKey,
                 SUBSTRING_INDEX(GROUP_CONCAT(t.nome ORDER BY t.inicio DESC SEPARATOR '||'), '||', 1) AS nome,
                 SUBSTRING_INDEX(GROUP_CONCAT(COALESCE(t.numero, '') ORDER BY t.inicio DESC SEPARATOR '||'), '||', 1) AS numero,
                 COUNT(*) AS total
          FROM tickets t
          WHERE ${baseWhere}
          GROUP BY DATE_FORMAT(DATE_SUB(DATE(t.inicio), INTERVAL WEEKDAY(t.inicio) DAY), '%Y-%m-%d'), t.clientKey
        ) agg
      ) ranked
      WHERE posicao <= 20
      ORDER BY periodo, posicao
    `),
    query<Record<string, unknown>>(sql`
      SELECT * FROM (
        SELECT periodo, clientKey, nome, numero, total,
               ROW_NUMBER() OVER (PARTITION BY periodo ORDER BY total DESC) AS posicao
        FROM (
          SELECT DATE_FORMAT(t.inicio, '%Y-%m-%d') AS periodo,
                 t.clientKey,
                 SUBSTRING_INDEX(GROUP_CONCAT(t.nome ORDER BY t.inicio DESC SEPARATOR '||'), '||', 1) AS nome,
                 SUBSTRING_INDEX(GROUP_CONCAT(COALESCE(t.numero, '') ORDER BY t.inicio DESC SEPARATOR '||'), '||', 1) AS numero,
                 COUNT(*) AS total
          FROM tickets t
          WHERE ${baseWhere}
          GROUP BY DATE_FORMAT(t.inicio, '%Y-%m-%d'), t.clientKey
        ) agg
      ) ranked
      WHERE posicao <= 20
      ORDER BY periodo, posicao
    `),
    query<Record<string, unknown>>(sql`
      SELECT DATE_FORMAT(DATE_SUB(DATE(t.inicio), INTERVAL WEEKDAY(t.inicio) DAY), '%Y-%m-%d') AS periodo,
             COUNT(*) AS total
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY DATE_FORMAT(DATE_SUB(DATE(t.inicio), INTERVAL WEEKDAY(t.inicio) DAY), '%Y-%m-%d')
    `),
    query<Record<string, unknown>>(sql`
      SELECT COALESCE(NULLIF(TRIM(t.departamento), ''), 'Não informado') AS chave,
             COUNT(*) AS total,
             AVG(t.tempoTotal) AS tempoMedio,
             AVG(t.primeiroEspera) AS espera1,
             AVG(t.esperaMedia) AS esperaMedia,
             MAX(COALESCE(t.maiorEspera, 0)) AS maiorEspera,
             SUM(CASE WHEN t.transferencias IS NOT NULL AND t.transferencias <> '' THEN 1 ELSE 0 END) AS comTransferencia
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY COALESCE(NULLIF(TRIM(t.departamento), ''), 'Não informado')
      ORDER BY total DESC
    `),
    query<Record<string, unknown>>(sql`
      SELECT COALESCE(NULLIF(TRIM(t.atendente), ''), 'Não informado') AS chave,
             COUNT(*) AS total,
             AVG(t.tempoTotal) AS tempoMedio,
             AVG(t.primeiroEspera) AS espera1,
             AVG(t.esperaMedia) AS esperaMedia,
             MAX(COALESCE(t.maiorEspera, 0)) AS maiorEspera,
             SUM(CASE WHEN t.transferencias IS NOT NULL AND t.transferencias <> '' THEN 1 ELSE 0 END) AS comTransferencia
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY COALESCE(NULLIF(TRIM(t.atendente), ''), 'Não informado')
      ORDER BY total DESC
      LIMIT 40
    `),
    query<Record<string, unknown>>(sql`
      SELECT COALESCE(NULLIF(TRIM(t.tipo), ''), 'Não informado') AS chave,
             COUNT(*) AS total,
             AVG(t.tempoTotal) AS tempoMedio,
             AVG(t.primeiroEspera) AS espera1,
             AVG(t.esperaMedia) AS esperaMedia,
             MAX(COALESCE(t.maiorEspera, 0)) AS maiorEspera,
             SUM(CASE WHEN t.transferencias IS NOT NULL AND t.transferencias <> '' THEN 1 ELSE 0 END) AS comTransferencia
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY COALESCE(NULLIF(TRIM(t.tipo), ''), 'Não informado')
      ORDER BY total DESC
    `),
    query<Record<string, unknown>>(sql`
      SELECT COALESCE(NULLIF(TRIM(t.assunto), ''), 'Sem assunto') AS chave,
             COUNT(*) AS total,
             AVG(t.tempoTotal) AS tempoMedio,
             AVG(t.primeiroEspera) AS espera1,
             AVG(t.esperaMedia) AS esperaMedia,
             MAX(COALESCE(t.maiorEspera, 0)) AS maiorEspera,
             SUM(CASE WHEN t.transferencias IS NOT NULL AND t.transferencias <> '' THEN 1 ELSE 0 END) AS comTransferencia
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY COALESCE(NULLIF(TRIM(t.assunto), ''), 'Sem assunto')
      ORDER BY total DESC
      LIMIT 15
    `),
    query<Record<string, unknown>>(sql`
      SELECT COALESCE(NULLIF(TRIM(t.deptMaiorEspera), ''), 'Não informado') AS departamento,
             COUNT(*) AS ocorrencias,
             AVG(t.maiorEspera) AS esperaMedia,
             MAX(t.maiorEspera) AS esperaMaxima
      FROM tickets t
      WHERE ${baseWhere}
      GROUP BY COALESCE(NULLIF(TRIM(t.deptMaiorEspera), ''), 'Não informado')
      ORDER BY ocorrencias DESC
    `),
  ]);

  const totalImportado = num(rawTotalsRows[0]?.total);
  const total = num(summaryRows[0]?.total);

  const summary: Summary = {
    total,
    clientes: num(summaryRows[0]?.clientes),
    receptivos: num(summaryRows[0]?.receptivos),
    ativos: num(summaryRows[0]?.ativos),
    outrosTipos: num(summaryRows[0]?.outros),
    tempoMedioAtendimento: numOrNull(summaryRows[0]?.tempoMedio),
    espera1Media: numOrNull(summaryRows[0]?.espera1),
    esperaMedia: numOrNull(summaryRows[0]?.esperaMedia),
    esperaTotal: num(summaryRows[0]?.esperaTotal),
    comTransferencia: num(summaryRows[0]?.comTransferencia),
    primeiroChamado: text(summaryRows[0]?.primeiro) || null,
    ultimoChamado: text(summaryRows[0]?.ultimo) || null,
    meses: num(summaryRows[0]?.meses),
    dias: num(summaryRows[0]?.dias),
    totalImportado,
    removidos: Math.max(0, totalImportado - total),
    clientesRemovidos: Math.max(0, num(rawTotalsRows[0]?.clientes) - num(summaryRows[0]?.clientes)),
    faixaMaiorEspera: numOrNull(totalsRows[0]?.maior),
  };

  const monthly: MonthlyRow[] = monthlyRows.map(row => ({
    periodo: text(row.periodo),
    rotulo: monthLabel(text(row.periodo)),
    total: num(row.total),
    clientes: num(row.clientes),
    receptivos: num(row.receptivos),
    ativos: num(row.ativos),
    tempoMedio: numOrNull(row.tempoMedio),
  }));

  const monthlyTotals = new Map(monthly.map(row => [row.periodo, row.total]));

  const hourlyRaw: HourRow[] = hourlyRows.map(row => ({
    periodo: text(row.periodo),
    hora: num(row.hora),
    faixa: hourLabel(num(row.hora)),
    total: num(row.total),
    clientes: num(row.clientes),
    receptivos: num(row.receptivos),
    ativos: num(row.ativos),
  }));

  const byPeriod = new Map<string, HourRow[]>();
  for (const row of hourlyRaw) {
    const list = byPeriod.get(row.periodo) ?? [];
    list.push(row);
    byPeriod.set(row.periodo, list);
  }

  const hourlyByMonth: HourRankingRow[] = [];
  for (const [periodo, list] of Array.from(byPeriod.entries()).sort()) {
    const periodTotal = monthlyTotals.get(periodo) ?? list.reduce((acc, r) => acc + r.total, 0);
    list
      .sort((a, b) => b.total - a.total)
      .forEach((row, index) => {
        hourlyByMonth.push({
          ...row,
          ranking: index + 1,
          percentual: periodTotal ? (row.total / periodTotal) * 100 : 0,
        });
      });
  }

  const daily: DailyRow[] = dailyRows.map(row => ({
    dia: text(row.dia),
    total: num(row.total),
    clientes: num(row.clientes),
    receptivos: num(row.receptivos),
    ativos: num(row.ativos),
  }));

  // Resumo por dia da semana (domingo primeiro).
  const weekdayAcc = new Map<number, { dias: number; total: number; clientes: number; pico: number }>();
  for (const row of daily) {
    const date = new Date(`${row.dia}T12:00:00`);
    const dow = Number.isNaN(date.getTime()) ? 0 : date.getDay();
    const acc = weekdayAcc.get(dow) ?? { dias: 0, total: 0, clientes: 0, pico: 0 };
    acc.dias += 1;
    acc.total += row.total;
    acc.clientes += row.clientes;
    acc.pico = Math.max(acc.pico, row.total);
    weekdayAcc.set(dow, acc);
  }

  const weekday: WeekdayRow[] = Array.from({ length: 7 }, (_, dow) => {
    const acc = weekdayAcc.get(dow) ?? { dias: 0, total: 0, clientes: 0, pico: 0 };
    return {
      dow,
      diaSemana: WEEKDAY_LABELS[dow],
      dias: acc.dias,
      total: acc.total,
      clientes: acc.clientes,
      mediaChamados: acc.dias ? acc.total / acc.dias : 0,
      mediaClientes: acc.dias ? acc.clientes / acc.dias : 0,
      pico: acc.pico,
    };
  });

  const matrix: MatrixRow[] = matrixRows.map(row => ({
    dow: (num(row.dow) + 1) % 7,
    hora: num(row.hora),
    total: num(row.total),
    clientes: num(row.clientes),
  }));

  const grandTotal = summary.total || 1;
  let running = 0;
  const clients: ClientRow[] = clientRows.map((row, index) => {
    const totalCliente = num(row.total);
    const percentual = (totalCliente / grandTotal) * 100;
    running += percentual;
    const numero = text(row.numero);
    return {
      clientKey: text(row.clientKey),
      nome: text(row.nome) || "Cliente sem nome",
      telefone: numero,
      telefoneFormatado: formatPhone(numero),
      total: totalCliente,
      receptivos: num(row.receptivos),
      ativos: num(row.ativos),
      tempoMedio: numOrNull(row.tempoMedio),
      esperaMedia: numOrNull(row.esperaMedia),
      ultimo: text(row.ultimo) || null,
      percentual,
      acumulado: running,
      posicao: index + 1,
    };
  });

  const mapTop = (rows: Record<string, unknown>[], totals: Map<string, number>): TopRow[] =>
    rows.map(row => {
      const periodo = text(row.periodo);
      const totalPeriodo = totals.get(periodo) ?? 0;
      return {
        periodo,
        clientKey: text(row.clientKey),
        nome: text(row.nome),
        telefone: formatPhone(text(row.numero)),
        total: num(row.total),
        percentual: totalPeriodo ? (num(row.total) / totalPeriodo) * 100 : 0,
      };
    });

  const weekTotals = new Map<string, number>();
  for (const row of weekTotalsRows) {
    weekTotals.set(text(row.periodo), num(row.total));
  }

  const topMonth = mapTop(topMonthRows, monthlyTotals);
  const topWeek = mapTop(topWeekRows, weekTotals);
  const topDay = mapTop(topDayRows, new Map(daily.map(row => [row.dia, row.total])));

  const mapGroup = (rows: Record<string, unknown>[]): GroupStatRow[] =>
    rows.map(row => ({
      chave: text(row.chave),
      total: num(row.total),
      tempoMedio: numOrNull(row.tempoMedio),
      espera1Media: numOrNull(row.espera1),
      esperaMedia: numOrNull(row.esperaMedia),
      maiorEspera: numOrNull(row.maiorEspera),
      comTransferencia: num(row.comTransferencia),
    }));

  const waitByDept: WaitDeptRow[] = waitDeptRows.map(row => ({
    departamento: text(row.departamento),
    ocorrencias: num(row.ocorrencias),
    esperaMedia: numOrNull(row.esperaMedia),
    esperaMaxima: numOrNull(row.esperaMaxima),
  }));

  const data: DashboardData = {
    generatedAt: new Date().toISOString(),
    summary,
    monthly,
    hourlyByMonth,
    daily,
    weekday,
    matrix,
    clients,
    topMonth,
    topWeek,
    topDay,
    byDepartment: mapGroup(departmentRows),
    byAgent: mapGroup(agentRows),
    byTipo: mapGroup(tipoRows),
    byAssunto: mapGroup(assuntoRows),
    waitByDept,
  };

  cache = { version: analyticsVersion, at: Date.now(), data };
  return data;
}

/* ------------------------------------------------------------------ */
/* Plano de atenção aos clientes                                      */
/* ------------------------------------------------------------------ */

export type AttentionClient = {
  clientKey: string;
  nome: string;
  telefone: string;
  total: number;
  recentes: number;
  percentual: number;
  tempoMedio: number | null;
  esperaMedia: number | null;
  transferencias: number;
  taxaTransferencia: number;
  ultimo: string | null;
  score: number;
  nivel: "Crítico" | "Alto" | "Moderado" | "Monitorar";
  motivos: string[];
  recomendacao: string;
};

export type AttentionData = {
  generatedAt: string;
  periodoRecente: string;
  resumo: {
    clientesAnalisados: number;
    criticos: number;
    altos: number;
    chamadosPrioritarios: number;
    percentualChamadosPrioritarios: number;
  };
  clientes: AttentionClient[];
};

function attentionCutoff(value: string | null): string {
  if (!value) return "1900-01-01 00:00:00";
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "1900-01-01 00:00:00";
  date.setDate(date.getDate() - 90);
  const pad2 = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} 00:00:00`;
}

/**
 * Ranqueia clientes que mais pressionam a operação. O score combina volume,
 * reincidência recente, espera, duração média e transferências — não é um
 * diagnóstico automático, mas uma fila objetiva para ação do gestor.
 */
export async function getAttention(): Promise<AttentionData> {
  const excluded = await exclusionFilter();
  const latestRows = await query<Record<string, unknown>>(sql`
    SELECT MAX(t.inicio) AS ultimo FROM tickets t WHERE t.inicio IS NOT NULL AND ${excluded}
  `);
  const latest = text(latestRows[0]?.ultimo) || null;
  const cutoff = attentionCutoff(latest);
  const rows = await query<Record<string, unknown>>(sql`
    SELECT t.clientKey, MAX(t.nome) AS nome, MAX(t.numero) AS numero,
           COUNT(*) AS total,
           SUM(CASE WHEN t.inicio >= ${cutoff} THEN 1 ELSE 0 END) AS recentes,
           AVG(t.tempoTotal) AS tempoMedio,
           AVG(t.esperaMedia) AS esperaMedia,
           SUM(CASE WHEN t.transferencias IS NOT NULL AND t.transferencias <> '' THEN 1 ELSE 0 END) AS transferencias,
           MAX(t.inicio) AS ultimo
    FROM tickets t
    WHERE t.inicio IS NOT NULL AND ${excluded}
    GROUP BY t.clientKey
    ORDER BY total DESC
  `);

  const raw = rows.map(row => ({
    clientKey: text(row.clientKey),
    nome: text(row.nome) || "Cliente sem nome",
    telefone: formatPhone(text(row.numero)),
    total: num(row.total),
    recentes: num(row.recentes),
    tempoMedio: numOrNull(row.tempoMedio),
    esperaMedia: numOrNull(row.esperaMedia),
    transferencias: num(row.transferencias),
    ultimo: text(row.ultimo) || null,
  }));

  const grandTotal = raw.reduce((sum, row) => sum + row.total, 0);
  const maxTotal = Math.max(1, ...raw.map(row => row.total));
  const maxRecentes = Math.max(1, ...raw.map(row => row.recentes));
  const maxEspera = Math.max(1, ...raw.map(row => row.esperaMedia ?? 0));
  const maxTempo = Math.max(1, ...raw.map(row => row.tempoMedio ?? 0));

  const clientes: AttentionClient[] = raw
    .map(row => {
      const taxaTransferencia = row.total ? row.transferencias / row.total : 0;
      const score = Math.round(
        (row.total / maxTotal) * 35 +
          (row.recentes / maxRecentes) * 25 +
          ((row.esperaMedia ?? 0) / maxEspera) * 20 +
          ((row.tempoMedio ?? 0) / maxTempo) * 15 +
          Math.min(1, taxaTransferencia) * 5
      );
      const motivos: string[] = [];
      if (row.total >= maxTotal * 0.55 || row.total >= raw[Math.min(4, raw.length - 1)]?.total) {
        motivos.push("alto volume de chamados");
      }
      if (row.recentes >= maxRecentes * 0.55) motivos.push("reincidência nos últimos 90 dias");
      if (row.esperaMedia !== null && row.esperaMedia >= maxEspera * 0.55) motivos.push("espera média elevada");
      if (row.tempoMedio !== null && row.tempoMedio >= maxTempo * 0.55) motivos.push("atendimento demorado");
      if (taxaTransferencia >= 0.25) motivos.push("muitas transferências");
      if (!motivos.length) motivos.push("comportamento dentro do padrão atual");

      const nivel: AttentionClient["nivel"] = score >= 70 ? "Crítico" : score >= 50 ? "Alto" : score >= 30 ? "Moderado" : "Monitorar";
      let recomendacao = "Monitorar mensalmente e manter o acompanhamento preventivo.";
      if (motivos.includes("reincidência nos últimos 90 dias")) {
        recomendacao = "Fazer contato preventivo, identificar a causa-raiz e criar uma orientação simples para o cliente.";
      } else if (motivos.includes("espera média elevada")) {
        recomendacao = "Revisar triagem e SLA desse cliente; criar uma rota de atendimento mais rápida para as demandas recorrentes.";
      } else if (motivos.includes("atendimento demorado")) {
        recomendacao = "Mapear os assuntos mais complexos e criar procedimento, FAQ ou treinamento para reduzir o tempo médio.";
      } else if (motivos.includes("alto volume de chamados")) {
        recomendacao = "Agendar revisão dos chamados repetidos e orientar o cliente sobre prevenção e autoatendimento.";
      }

      return {
        ...row,
        percentual: grandTotal ? (row.total / grandTotal) * 100 : 0,
        taxaTransferencia,
        score,
        nivel,
        motivos: motivos.slice(0, 3),
        recomendacao,
      };
    })
    .sort((a, b) => b.score - a.score || b.total - a.total)
    .slice(0, 50);

  const prioritarios = clientes.filter(client => client.nivel === "Crítico" || client.nivel === "Alto");
  const chamadosPrioritarios = prioritarios.reduce((sum, client) => sum + client.total, 0);
  return {
    generatedAt: new Date().toISOString(),
    periodoRecente: latest ? `90 dias até ${latest.slice(0, 10)}` : "últimos 90 dias",
    resumo: {
      clientesAnalisados: raw.length,
      criticos: clientes.filter(client => client.nivel === "Crítico").length,
      altos: clientes.filter(client => client.nivel === "Alto").length,
      chamadosPrioritarios,
      percentualChamadosPrioritarios: grandTotal ? (chamadosPrioritarios / grandTotal) * 100 : 0,
    },
    clientes,
  };
}

export type RiskClient = {
  clientKey: string;
  nome: string;
  total: number;
  recentes: number;
  esperaMedia: number | null;
  tempoMedio: number | null;
  transferencias: number;
  score: number;
  nivel: "Crítico" | "Alto" | "Moderado" | "Baixo";
  sinais: string[];
};

export type RiskData = {
  generatedAt: string;
  resumo: {
    scoreGeral: number;
    nivel: RiskClient["nivel"];
    clientesCriticos: number;
    clientesAltoRisco: number;
    chamadosEmRisco: number;
    percentualEmRisco: number;
    transferencias: number;
    esperaMedia: number | null;
  };
  clientes: RiskClient[];
  departamentos: Array<{ nome: string; total: number; esperaMedia: number | null; transferencias: number; score: number }>;
};

/** Mede risco operacional: concentração, reincidência, espera, duração e transferências. */
export async function getRisk(): Promise<RiskData> {
  const excluded = await exclusionFilter();
  const [summaryRows, latestRows, clientRows, departmentRows] = await Promise.all([
    query<Record<string, unknown>>(sql`SELECT COUNT(*) AS total, AVG(t.esperaMedia) AS espera, SUM(CASE WHEN t.transferencias IS NOT NULL AND t.transferencias <> '' THEN 1 ELSE 0 END) AS transferencias FROM tickets t WHERE t.inicio IS NOT NULL AND ${excluded}`),
    query<Record<string, unknown>>(sql`SELECT MAX(t.inicio) AS ultimo FROM tickets t WHERE t.inicio IS NOT NULL AND ${excluded}`),
    query<Record<string, unknown>>(sql`SELECT t.clientKey, MAX(t.nome) AS nome, COUNT(*) AS total, SUM(CASE WHEN t.inicio >= DATE_SUB((SELECT MAX(inicio) FROM tickets WHERE inicio IS NOT NULL), INTERVAL 90 DAY) THEN 1 ELSE 0 END) AS recentes, AVG(t.esperaMedia) AS esperaMedia, AVG(t.tempoTotal) AS tempoMedio, SUM(CASE WHEN t.transferencias IS NOT NULL AND t.transferencias <> '' THEN 1 ELSE 0 END) AS transferencias FROM tickets t WHERE t.inicio IS NOT NULL AND ${excluded} GROUP BY t.clientKey ORDER BY total DESC`),
    query<Record<string, unknown>>(sql`SELECT COALESCE(t.departamento, 'Sem departamento') AS nome, COUNT(*) AS total, AVG(t.esperaMedia) AS esperaMedia, SUM(CASE WHEN t.transferencias IS NOT NULL AND t.transferencias <> '' THEN 1 ELSE 0 END) AS transferencias FROM tickets t WHERE t.inicio IS NOT NULL AND ${excluded} GROUP BY t.departamento ORDER BY total DESC LIMIT 20`),
  ]);

  const total = num(summaryRows[0]?.total);
  const maxTotal = Math.max(1, ...clientRows.map(row => num(row.total)));
  const maxRecentes = Math.max(1, ...clientRows.map(row => num(row.recentes)));
  const maxEspera = Math.max(1, ...clientRows.map(row => num(row.esperaMedia)));
  const maxTempo = Math.max(1, ...clientRows.map(row => num(row.tempoMedio)));
  const clients = clientRows.map(row => {
    const rowTotal = num(row.total);
    const recentes = num(row.recentes);
    const espera = numOrNull(row.esperaMedia);
    const tempo = numOrNull(row.tempoMedio);
    const transferencias = num(row.transferencias);
    const score = Math.round((rowTotal / maxTotal) * 30 + (recentes / maxRecentes) * 25 + (num(espera) / maxEspera) * 20 + (num(tempo) / maxTempo) * 15 + (rowTotal ? transferencias / rowTotal : 0) * 10);
    const sinais: string[] = [];
    if (rowTotal >= maxTotal * 0.6) sinais.push("concentração de volume");
    if (recentes >= maxRecentes * 0.6) sinais.push("reincidência recente");
    if (espera !== null && espera >= maxEspera * 0.6) sinais.push("espera elevada");
    if (tempo !== null && tempo >= maxTempo * 0.6) sinais.push("atendimento demorado");
    if (transferencias > 0 && transferencias / rowTotal >= 0.25) sinais.push("muitas transferências");
    return { clientKey: text(row.clientKey), nome: text(row.nome) || "Cliente sem nome", total: rowTotal, recentes, esperaMedia: espera, tempoMedio: tempo, transferencias, score, nivel: score >= 70 ? "Crítico" : score >= 50 ? "Alto" : score >= 30 ? "Moderado" : "Baixo", sinais: sinais.slice(0, 3) } satisfies RiskClient;
  }).sort((a, b) => b.score - a.score || b.total - a.total).slice(0, 50);

  const departamentos = departmentRows.map(row => {
    const rowTotal = num(row.total);
    const espera = numOrNull(row.esperaMedia);
    const transferencias = num(row.transferencias);
    return { nome: text(row.nome), total: rowTotal, esperaMedia: espera, transferencias, score: Math.round((rowTotal / Math.max(1, ...departmentRows.map(item => num(item.total)))) * 60 + (num(espera) / Math.max(1, ...departmentRows.map(item => num(item.esperaMedia)))) * 25 + (rowTotal ? transferencias / rowTotal : 0) * 15) };
  }).sort((a, b) => b.score - a.score);
  const prioritarios = clients.filter(client => client.nivel === "Crítico" || client.nivel === "Alto");
  const chamadosEmRisco = prioritarios.reduce((sum, client) => sum + client.total, 0);
  const scoreGeral = total ? Math.round((clients.reduce((sum, client) => sum + client.score * client.total, 0) / total)) : 0;
  return {
    generatedAt: new Date().toISOString(),
    resumo: { scoreGeral, nivel: scoreGeral >= 70 ? "Crítico" : scoreGeral >= 50 ? "Alto" : scoreGeral >= 30 ? "Moderado" : "Baixo", clientesCriticos: clients.filter(client => client.nivel === "Crítico").length, clientesAltoRisco: clients.filter(client => client.nivel === "Alto").length, chamadosEmRisco, percentualEmRisco: total ? (chamadosEmRisco / total) * 100 : 0, transferencias: num(summaryRows[0]?.transferencias), esperaMedia: numOrNull(summaryRows[0]?.espera) },
    clientes: clients,
    departamentos,
  };
}

export type PeakRangeFilters = { de: string; ate: string };

export type PeakRangeData = {
  de: string;
  ate: string;
  total: number;
  clientes: number;
  pico: { hora: number; faixa: string; total: number; percentual: number } | null;
  horas: Array<{ hora: number; faixa: string; total: number; clientes: number; receptivos: number; ativos: number; percentual: number }>;
};

/** Retorna o volume e o horário de pico para qualquer intervalo escolhido. */
export async function getPeakRange(filters: PeakRangeFilters): Promise<PeakRangeData> {
  const excluded = await exclusionFilter();
  const where = sql`t.inicio IS NOT NULL AND t.inicio >= ${`${filters.de} 00:00:00`} AND t.inicio <= ${`${filters.ate} 23:59:59`} AND ${excluded}`;
  const [summaryRows, hourRows] = await Promise.all([
    query<Record<string, unknown>>(sql`
      SELECT COUNT(*) AS total, COUNT(DISTINCT t.clientKey) AS clientes
      FROM tickets t WHERE ${where}
    `),
    query<Record<string, unknown>>(sql`
      SELECT HOUR(t.inicio) AS hora, COUNT(*) AS total,
             COUNT(DISTINCT t.clientKey) AS clientes,
             SUM(CASE WHEN t.tipo = 'Receptivo' THEN 1 ELSE 0 END) AS receptivos,
             SUM(CASE WHEN t.tipo = 'Ativo' THEN 1 ELSE 0 END) AS ativos
      FROM tickets t
      WHERE ${where}
      GROUP BY HOUR(t.inicio)
      ORDER BY total DESC, hora ASC
    `),
  ]);

  const total = num(summaryRows[0]?.total);
  const byHour = new Map<number, { total: number; clientes: number; receptivos: number; ativos: number }>();
  for (const row of hourRows) {
    byHour.set(num(row.hora), {
      total: num(row.total),
      clientes: num(row.clientes),
      receptivos: num(row.receptivos),
      ativos: num(row.ativos),
    });
  }

  const horas = Array.from({ length: 24 }, (_, hora) => {
    const current = byHour.get(hora) ?? { total: 0, clientes: 0, receptivos: 0, ativos: 0 };
    return {
      hora,
      faixa: hourLabel(hora),
      ...current,
      percentual: total ? (current.total / total) * 100 : 0,
    };
  }).sort((a, b) => b.total - a.total || a.hora - b.hora);

  const peak = horas[0]?.total
    ? { hora: horas[0].hora, faixa: horas[0].faixa, total: horas[0].total, percentual: horas[0].percentual }
    : null;
  return { de: filters.de, ate: filters.ate, total, clientes: num(summaryRows[0]?.clientes), pico: peak, horas };
}

export type DailyRangeData = {
  de: string;
  ate: string;
  total: number;
  diasComChamados: number;
  dias: Array<{
    data: string;
    total: number;
    clientes: number;
    receptivos: number;
    ativos: number;
    percentual: number;
    pico: { faixa: string; total: number } | null;
  }>;
};

/** Relatório diário: cada data traz volume e seu próprio horário de pico. */
export async function getDailyRange(filters: PeakRangeFilters): Promise<DailyRangeData> {
  const excluded = await exclusionFilter();
  const where = sql`t.inicio IS NOT NULL AND t.inicio >= ${`${filters.de} 00:00:00`} AND t.inicio <= ${`${filters.ate} 23:59:59`} AND ${excluded}`;
  const [summaryRows, dailyRows, peakRows] = await Promise.all([
    query<Record<string, unknown>>(sql`SELECT COUNT(*) AS total FROM tickets t WHERE ${where}`),
    query<Record<string, unknown>>(sql`SELECT DATE(t.inicio) AS data, COUNT(*) AS total, COUNT(DISTINCT t.clientKey) AS clientes, SUM(CASE WHEN t.tipo = 'Receptivo' THEN 1 ELSE 0 END) AS receptivos, SUM(CASE WHEN t.tipo = 'Ativo' THEN 1 ELSE 0 END) AS ativos FROM tickets t WHERE ${where} GROUP BY DATE(t.inicio) ORDER BY data ASC`),
    query<Record<string, unknown>>(sql`SELECT DATE(t.inicio) AS data, HOUR(t.inicio) AS hora, COUNT(*) AS total FROM tickets t WHERE ${where} GROUP BY DATE(t.inicio), HOUR(t.inicio) ORDER BY data ASC, total DESC, hora ASC`),
  ]);
  const total = num(summaryRows[0]?.total);
  const peaks = new Map<string, { faixa: string; total: number }>();
  for (const row of peakRows) {
    const date = text(row.data).slice(0, 10);
    if (!peaks.has(date)) peaks.set(date, { faixa: hourLabel(num(row.hora)), total: num(row.total) });
  }
  const dias = dailyRows.map(row => {
    const data = text(row.data).slice(0, 10);
    return { data, total: num(row.total), clientes: num(row.clientes), receptivos: num(row.receptivos), ativos: num(row.ativos), percentual: total ? (num(row.total) / total) * 100 : 0, pico: peaks.get(data) ?? null };
  });
  return { de: filters.de, ate: filters.ate, total, diasComChamados: dias.length, dias };
}

/* ------------------------------------------------------------------ */
/* Lista detalhada de chamados                                         */
/* ------------------------------------------------------------------ */

export type TicketFilters = {
  busca?: string;
  tipo?: string;
  departamento?: string;
  de?: string;
  ate?: string;
  page: number;
  pageSize: number;
  ordenarPor: "inicio" | "tempoTotal" | "esperaMedia" | "nome";
  direcao: "asc" | "desc";
};

export type TicketListItem = {
  id: number;
  protocolo: string | null;
  nome: string;
  numero: string;
  atendente: string | null;
  departamento: string | null;
  conexao: string | null;
  inicio: string | null;
  encerramento: string | null;
  assunto: string | null;
  resumo: string | null;
  tempoTotal: number | null;
  primeiroEspera: number | null;
  esperaMedia: number | null;
  tipo: string | null;
  transferencias: string | null;
  deptMaiorEspera: string | null;
  maiorEspera: number | null;
};

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, match => `\\${match}`);
}

/**
 * Condições compartilhadas entre a listagem paginada e a exportação CSV.
 * A busca por nome usa o texto normalizado (sem acento/caixa), então "cantina"
 * encontra "Cantina SENAI"; telefones digitados são comparados sem máscara.
 */
async function ticketConditions(filters: TicketFilters): Promise<SQL> {
  const conditions: SQL[] = [sql`t.inicio IS NOT NULL`, await exclusionFilter()];

  const busca = filters.busca?.trim();
  if (busca) {
    const parts: SQL[] = [];
    const normalizado = normalizeName(busca);
    if (normalizado) parts.push(sql`t.nomeNorm LIKE ${`%${escapeLike(normalizado)}%`}`);

    const digitos = busca.replace(/\D+/g, "");
    if (digitos.length >= 3) parts.push(sql`t.numero LIKE ${`%${digitos}%`}`);

    const texto = `%${escapeLike(busca)}%`;
    parts.push(sql`t.protocolo LIKE ${texto}`);
    parts.push(sql`LOWER(t.assunto) LIKE ${`%${busca.toLowerCase()}%`}`);

    if (parts.length) conditions.push(sql`(${sql.join(parts, sql` OR `)})`);
  }

  if (filters.tipo) conditions.push(sql`t.tipo = ${filters.tipo}`);
  if (filters.departamento) conditions.push(sql`t.departamento = ${filters.departamento}`);
  if (filters.de) conditions.push(sql`t.inicio >= ${`${filters.de} 00:00:00`}`);
  if (filters.ate) conditions.push(sql`t.inicio <= ${`${filters.ate} 23:59:59`}`);

  return sql.join(conditions, sql` AND `);
}

const TICKET_COLUMNS = sql`t.id, t.protocolo, t.nome, t.numero, t.atendente, t.departamento, t.conexao,
             t.inicio, t.encerramento, t.assunto, t.resumo, t.tempoTotal, t.primeiroEspera,
             t.esperaMedia, t.tipo, t.transferencias, t.deptMaiorEspera, t.maiorEspera`;

function mapTicketRow(row: Record<string, unknown>): TicketListItem {
  return {
    id: num(row.id),
    protocolo: text(row.protocolo) || null,
    nome: text(row.nome),
    numero: formatPhone(text(row.numero)),
    atendente: text(row.atendente) || null,
    departamento: text(row.departamento) || null,
    conexao: text(row.conexao) || null,
    inicio: text(row.inicio) || null,
    encerramento: text(row.encerramento) || null,
    assunto: text(row.assunto) || null,
    resumo: text(row.resumo) || null,
    tempoTotal: numOrNull(row.tempoTotal),
    primeiroEspera: numOrNull(row.primeiroEspera),
    esperaMedia: numOrNull(row.esperaMedia),
    tipo: text(row.tipo) || null,
    transferencias: text(row.transferencias) || null,
    deptMaiorEspera: text(row.deptMaiorEspera) || null,
    maiorEspera: numOrNull(row.maiorEspera),
  };
}

export async function listTickets(filters: TicketFilters): Promise<{
  rows: TicketListItem[];
  total: number;
}> {
  const where = await ticketConditions(filters);

  const sortColumn =
    filters.ordenarPor === "tempoTotal"
      ? sql`t.tempoTotal`
      : filters.ordenarPor === "esperaMedia"
        ? sql`t.esperaMedia`
        : filters.ordenarPor === "nome"
          ? sql`t.nome`
          : sql`t.inicio`;
  const direction = filters.direcao === "asc" ? sql`ASC` : sql`DESC`;
  const offset = (filters.page - 1) * filters.pageSize;

  const [rows, countRows] = await Promise.all([
    query<Record<string, unknown>>(sql`
      SELECT ${TICKET_COLUMNS}
      FROM tickets t
      WHERE ${where}
      ORDER BY ${sortColumn} ${direction}
      LIMIT ${filters.pageSize} OFFSET ${offset}
    `),
    query<Record<string, unknown>>(sql`
      SELECT COUNT(*) AS total FROM tickets t WHERE ${where}
    `),
  ]);

  return {
    rows: rows.map(mapTicketRow),
    total: num(countRows[0]?.total),
  };
}

/** Exportação: todas as linhas do filtro atual, limitadas a 50 mil. */
export async function exportTickets(
  filters: Omit<TicketFilters, "page" | "pageSize">
): Promise<{ rows: TicketListItem[]; total: number; truncated: boolean }> {
  const where = await ticketConditions({ ...filters, page: 1, pageSize: 50_000 });
  const direction = filters.direcao === "asc" ? sql`ASC` : sql`DESC`;
  const sortColumn =
    filters.ordenarPor === "tempoTotal"
      ? sql`t.tempoTotal`
      : filters.ordenarPor === "esperaMedia"
        ? sql`t.esperaMedia`
        : filters.ordenarPor === "nome"
          ? sql`t.nome`
          : sql`t.inicio`;

  const [rows, countRows] = await Promise.all([
    query<Record<string, unknown>>(sql`
      SELECT ${TICKET_COLUMNS}
      FROM tickets t
      WHERE ${where}
      ORDER BY ${sortColumn} ${direction}
      LIMIT 50000
    `),
    query<Record<string, unknown>>(sql`
      SELECT COUNT(*) AS total FROM tickets t WHERE ${where}
    `),
  ]);

  const total = num(countRows[0]?.total);
  return { rows: rows.map(mapTicketRow), total, truncated: total > rows.length };
}

export async function countImported(): Promise<number> {
  const rows = await query<Record<string, unknown>>(sql`SELECT COUNT(*) AS total FROM tickets`);
  return num(rows[0]?.total);
}
