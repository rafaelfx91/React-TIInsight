import { sql } from "drizzle-orm";
import type { InsertTicket } from "../drizzle/schema";
import { exclusions, imports, tickets } from "../drizzle/schema";
import { getDb } from "./db";
import { countImported, invalidateAnalytics } from "./analytics";
import { getSettings } from "./auth";
import { normalizeName, normalizePhone } from "./normalize";

/** Gerador pseudoaleatório determinístico, para a base demonstrativa ser estável. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const CLIENTES: { nome: string; telefone: string }[] = [
  { nome: "Cinthia - SOS Bebidas", telefone: "5511997000111" },
  { nome: "Piassa Hidráulica e Aquecedores", telefone: "5511997000112" },
  { nome: "Flavio | Caipira Tintas", telefone: "5511997000113" },
  { nome: "Mercado Bom Preço", telefone: "5511997000114" },
  { nome: "Padaria Estrela", telefone: "5511997000115" },
  { nome: "Auto Peças Silva", telefone: "5511997000116" },
  { nome: "Farmácia Vida", telefone: "5511997000117" },
  { nome: "Restaurante Sabor Caseiro", telefone: "5511997000118" },
  { nome: "Clínica Bem Viver", telefone: "5511997000119" },
  { nome: "Distribuidora Central", telefone: "5511997000120" },
  { nome: "Ótica Visão Clara", telefone: "5511997000121" },
  { nome: "Academia Força Total", telefone: "5511997000122" },
  { nome: "Boutique Elegance", telefone: "5511997000123" },
  { nome: "Pet Shop Amigo Fiel", telefone: "5511997000124" },
  { nome: "Construtora Horizonte", telefone: "5511997000125" },
  { nome: "Colégio Novo Saber", telefone: "5511997000126" },
  { nome: "Transportes Rápido Sul", telefone: "5511997000127" },
  { nome: "Lanches do Zé", telefone: "5511997000128" },
  { nome: "Floricultura Primavera", telefone: "5511997000129" },
  { nome: "Móveis Planejados Lar", telefone: "5511997000130" },
  { nome: "Cantina SENAI", telefone: "5511997000131" },
  { nome: "Gráfica Impressa Bem", telefone: "5511997000132" },
  { nome: "Hotel Boa Estadia", telefone: "5511997000133" },
  { nome: "Oficina do Paulo", telefone: "5511997000134" },
  { nome: "Salão Beleza Pura", telefone: "5511997000135" },
  { nome: "Loja Tudo em Casa", telefone: "5511997000136" },
  { nome: "Pizzaria Forno a Lenha", telefone: "5511997000137" },
  { nome: "Consultório Odonto Sorriso", telefone: "5511997000138" },
  { nome: "Supermercado Econômico", telefone: "5511997000139" },
  { nome: "Empório Natural", telefone: "5511997000140" },
  { nome: "Marmoraria Pedra Firme", telefone: "5511997000141" },
  { nome: "Bebidas Geladas Express", telefone: "5511997000142" },
  { nome: "Lavanderia Clean", telefone: "5511997000143" },
  { nome: "Ar Condicionado Frio Certo", telefone: "5511997000144" },
  { nome: "Mecânica Diesel Forte", telefone: "5511997000145" },
  { nome: "SOS Bebidas - Filial 2", telefone: "5511997000146" },
  { nome: "Piassa Aquecedores - Matriz", telefone: "5511997000147" },
  { nome: "Caipira Tintas - Loja 2", telefone: "5511997000148" },
  { nome: "Casa das Tintas", telefone: "5511997000149" },
  { nome: "Vidraçaria Transparente", telefone: "5511997000150" },
  { nome: "Marcenaria Bom Madeiro", telefone: "5511997000151" },
  { nome: "Padoca da Esquina", telefone: "5511997000152" },
  { nome: "Empresa Teste Sem Fone", telefone: "" },
  { nome: "Cliente Balcão", telefone: "" },
];

const EXCLUIDOS = [
  { nome: "Pedro W", telefone: "5511997000901" },
  { nome: "Careca", telefone: "5511997000902" },
  { nome: "Laerte", telefone: "5511997000903" },
  { nome: "Elisabeth | Cantina SENAI", telefone: "5511997000904" },
  { nome: "Simone", telefone: "5511997000905" },
  { nome: "Financeiro BuildSolutions", telefone: "5511997000906" },
];

const EXCLUSOES_PADRAO = [
  { kind: "name" as const, value: "PEDRO W", label: "Pedro W" },
  { kind: "name" as const, value: "CARECA", label: "Careca" },
  { kind: "name" as const, value: "LAERTE", label: "Laerte" },
  { kind: "name" as const, value: "ELISABETH", label: "Elisabeth | Cantina SENAI" },
  { kind: "name" as const, value: "SIMONE", label: "Simone" },
  { kind: "name" as const, value: "FINANCEIRO BUILDSOLUTIONS", label: "Financeiro BuildSolutions" },
];

const ATENDENTES = ["Pedro Campos", "Marcon", "Ana Lima", "Júlia Souza", "Rafael Dias"];
const DEPARTAMENTOS = ["Suporte", "BuildSolutions", "Financeiro", "Comercial", "Implantação"];
const CONEXOES = ["Suporte", "BuildSolutions"];
const ASSUNTOS = [
  "DUVIDAS EM GERAL",
  "Sem assunto",
  "Acesso ao sistema",
  "Erro de conexão",
  "Financeiro",
  "Instalação de equipamento",
];

const VOLUME_BASE: Record<number, number> = { 0: 3, 1: 46, 2: 49, 3: 52, 4: 50, 5: 44, 6: 12 };

/** Distribuição de horários com picos no período da manhã e no início da tarde. */
const PESO_HORA = [
  1, 0, 0, 0, 0, 0, 2, 6, 24, 34, 30, 18, 8, 16, 22, 20, 16, 12, 7, 4, 2, 1, 1, 0,
];

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function formatDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function pickWeighted<T>(items: T[], weights: number[], random: () => number): T {
  const total = weights.reduce((acc, value) => acc + value, 0);
  let target = random() * total;
  for (let i = 0; i < items.length; i += 1) {
    target -= weights[i];
    if (target <= 0) return items[i];
  }
  return items[items.length - 1];
}

export async function ensureSeedData(): Promise<void> {
  await getSettings();

  const db = await getDb();
  if (!db) return;

  const existing = await countImported();
  if (existing > 0) return;

  const random = createRandom(20261127);

  const existingExclusions = await db.select({ id: exclusions.id }).from(exclusions).limit(1);
  if (existingExclusions.length === 0) {
    await db.insert(exclusions).values(EXCLUSOES_PADRAO);
  }

  const [importRecord] = await db
    .insert(imports)
    .values({
      fileName: "Base de demonstração (13 meses)",
      rowCount: 0,
      source: "demo",
    })
    .$returningId();

  const importId = importRecord?.id ?? null;
  const rows: InsertTicket[] = [];
  const start = new Date(2025, 10, 20);
  const end = new Date(2026, 10, 27);
  let counter = 0;

  for (let day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
    const dow = day.getDay();
    const base = VOLUME_BASE[dow];
    const seasonal = 1 + 0.25 * Math.sin((day.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 40));
    const volume = Math.max(0, Math.round(base * seasonal * (0.8 + random() * 0.45)));

    for (let i = 0; i < volume; i += 1) {
      const hour = Number(pickWeighted([...PESO_HORA.keys()], PESO_HORA, random));
      const minute = Math.floor(random() * 60);
      const when = new Date(day);
      when.setHours(hour, minute, Math.floor(random() * 60), 0);

      const isExcluded = random() < 0.07;
      const client = isExcluded
        ? EXCLUIDOS[Math.floor(random() * EXCLUIDOS.length)]
        : CLIENTES[Math.floor(random() * CLIENTES.length)];

      const tempoTotal = Math.round(180 + random() * 2100);
      const espera1 = Math.round(random() * 120);
      const esperaMedia = Math.round(espera1 * (0.7 + random() * 0.8));
      const maiorEspera = Math.max(espera1, Math.round(esperaMedia * (1 + random() * 2)));
      const fimMaior = new Date(when.getTime() + maiorEspera * 1000);
      const tipo = random() < 0.85 ? "Receptivo" : "Ativo";
      const departamento = pickWeighted(DEPARTAMENTOS, [62, 18, 8, 7, 5], random);
      const atendente = ATENDENTES[Math.floor(random() * ATENDENTES.length)];
      const conexao = departamento === "Suporte" ? CONEXOES[0] : CONEXOES[1];
      const transferencia = random() < 0.18 ? "Manual" : null;

      counter += 1;
      const numeroNorm = normalizePhone(client.telefone);
      const nomeNorm = normalizeName(client.nome);

      rows.push({
        importId,
        protocolo: String(20261100000000 + counter),
        nome: client.nome,
        nomeNorm,
        numero: client.telefone || null,
        numeroNorm,
        atendente,
        tags: null,
        departamento,
        conexao,
        inicio: formatDate(when),
        encerramento: random() < 0.92 ? formatDate(new Date(when.getTime() + tempoTotal * 1000)) : null,
        assunto: pickWeighted(ASSUNTOS, [38, 26, 14, 10, 7, 5], random),
        resumo: null,
        tempoTotal,
        primeiroEspera: espera1,
        esperaMedia,
        tipo,
        transferencias: transferencia,
        deptMaiorEspera: departamento,
        maiorEspera,
        inicioMaiorEspera: formatDate(when),
        fimMaiorEspera: formatDate(fimMaior),
        clientKey: numeroNorm || `n:${nomeNorm}`,
      });
    }
  }

  for (let i = 0; i < rows.length; i += 500) {
    await db.insert(tickets).values(rows.slice(i, i + 500));
  }

  if (importId) {
    await db.execute(sql`UPDATE imports SET rowCount = ${rows.length} WHERE id = ${importId}`);
  }

  invalidateAnalytics();
  console.log(`[seed] Base demonstrativa criada com ${rows.length} chamados.`);
}
