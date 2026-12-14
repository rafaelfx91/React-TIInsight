/**
 * Utilitários de normalização usados na importação, nas exclusões e nos
 * relatórios. Datas são tratadas como texto "YYYY-MM-DD HH:MM:SS" para evitar
 * qualquer deslocamento de fuso horário entre o arquivo e o banco.
 */

const DIACRITICS = /[\u0300-\u036f]/g;

/** Maiúsculas, sem acento e sem pontuação — base para agrupar e comparar nomes. */
export function normalizeName(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .normalize("NFD")
    .replace(DIACRITICS, "")
    .replace(/[^A-Za-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

/** Apenas dígitos, sem o código do país 55 quando o número é brasileiro completo. */
export function normalizePhone(value: unknown): string {
  if (value === null || value === undefined) return "";
  let digits = String(value).replace(/\D+/g, "");
  if (digits.length > 11 && digits.startsWith("55")) digits = digits.slice(2);
  // Números truncados (notação científica, DDD ausente) não identificam o
  // cliente: nesse caso o agrupamento acontece pelo nome.
  if (digits.length < 10) return "";
  return digits;
}

/** Formata 5511998877665 / 11998877665 como +55 (11) 99887-7665. */
export function formatPhone(value: unknown): string {
  if (value === null || value === undefined) return "";
  let digits = String(value).replace(/\D+/g, "");
  if (digits.length > 11 && digits.startsWith("55")) digits = digits.slice(2);
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return digits;
}

/**
 * Corrige textos que chegaram com a codificação duplicada (ex.: "HidrÃ¡ulica"),
 * comum quando o export do sistema grava UTF-8 e a planilha lê como latin1.
 */
export function fixMojibake(value: string): string {
  if (!/[ÃÂ][\u0080-\u00BF]/.test(value)) return value;
  const repaired = Buffer.from(value, "latin1").toString("utf8");
  return repaired.includes("\uFFFD") ? value : repaired;
}

export function cleanText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = fixMojibake(String(value)).replace(/\s+/g, " ").trim();
  return text.length ? text : null;
}

function pad(value: number, size = 2): string {
  return String(value).padStart(size, "0");
}

function toSqlDate(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    ` ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

/** Excel serial number (base 1899-12-30) → string SQL. */
function fromExcelSerial(serial: number): string | null {
  if (!Number.isFinite(serial) || serial <= 0) return null;
  const ms = Math.round((serial - 25569) * 86400 * 1000);
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  return toSqlDate(date);
}

/**
 * Aceita Date, número serial do Excel, "DD/MM/AAAA HH:mm", "AAAA-MM-DD HH:mm:ss"
 * ou ISO. Retorna "YYYY-MM-DD HH:MM:SS" ou null.
 */
export function parseDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : toSqlDate(value);
  }

  if (typeof value === "number") {
    return fromExcelSerial(value);
  }

  const text = String(value).trim();
  if (!text) return null;

  // DD/MM/AAAA [HH:mm[:ss]]
  const br = text.match(
    /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (br) {
    const day = Number(br[1]);
    const month = Number(br[2]);
    let year = Number(br[3]);
    if (year < 100) year += 2000;
    const hour = Number(br[4] ?? 0);
    const minute = Number(br[5] ?? 0);
    const second = Number(br[6] ?? 0);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${year}-${pad(month)}-${pad(day)} ${pad(hour)}:${pad(minute)}:${pad(second)}`;
  }

  // AAAA-MM-DD[ T]HH:mm[:ss]
  const iso = text.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (iso) {
    return `${iso[1]}-${pad(Number(iso[2]))}-${pad(Number(iso[3]))} ${pad(Number(iso[4] ?? 0))}:${pad(Number(iso[5] ?? 0))}:${pad(Number(iso[6] ?? 0))}`;
  }

  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return toSqlDate(parsed);

  return null;
}

/** "00:11:14", "1:02:03" ou fração do dia do Excel → segundos. */
export function parseDuration(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;

  if (value instanceof Date) {
    return (
      value.getHours() * 3600 + value.getMinutes() * 60 + value.getSeconds()
    );
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    // Excel guarda durações como fração do dia (0 < x < 1). Números inteiros
    // nessa coluna são segundos (ex.: 45 = 00:00:45), não dias.
    return value >= 1 ? Math.round(value) : Math.round(value * 86400);
  }

  const text = String(value).trim();
  if (!text) return null;

  const clock = text.match(/^(\d{1,3}):(\d{2})(?::(\d{2}))?$/);
  if (clock) {
    return Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3] ?? 0);
  }

  const br = text.match(/^(\d{1,3})h(?:\s*(\d{1,2})m)?(?:\s*(\d{1,2})s)?$/i);
  if (br) {
    return Number(br[1]) * 3600 + Number(br[2] ?? 0) * 60 + Number(br[3] ?? 0);
  }

  const numeric = Number(text.replace(",", "."));
  if (Number.isFinite(numeric) && numeric >= 0) {
    return numeric >= 1 ? Math.round(numeric) : Math.round(numeric * 86400);
  }

  return null;
}

export function normalizeTipo(value: unknown): string {
  const text = normalizeName(value);
  if (!text) return "Não informado";
  if (text.includes("RECEP")) return "Receptivo";
  if (text.includes("ATIV")) return "Ativo";
  return cleanText(value) ?? "Não informado";
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "—";
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** Texto de duração amigável: "2h 14min". */
export function humanDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "—";
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.round((total % 3600) / 60);
  if (h === 0) return `${m}min`;
  return `${h}h ${pad(m)}min`;
}

export const WEEKDAYS = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
] as const;

export function weekdayName(index: number): string {
  return WEEKDAYS[index] ?? "—";
}
