// Lógica pura del radar (diseño h2-diseno.md §2.2 y §2.4): semanas, temas, precios y credencial. Sin acceso a D1.
import { sha256Hex, timingSafeEqual } from "../crypto.js";
import type { Env } from "../env.js";

/** Semana ISO 8601 en UTC: «2026-W52». */
export function isoWeek(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dia = t.getUTCDay() || 7; // lunes = 1 … domingo = 7
  t.setUTCDate(t.getUTCDate() + 4 - dia); // el jueves de esa semana fija el año ISO
  const inicio = Date.UTC(t.getUTCFullYear(), 0, 1);
  const semana = Math.ceil(((t.getTime() - inicio) / 86_400_000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(semana).padStart(2, "0")}`;
}

const limpiar = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

/** Clave y valor normalizados y unidos con U+001F; null si el valor queda vacío (§2.2). */
export function normalizeTopic(key: string, value: string): string | null {
  const v = limpiar(value);
  if (v === "") return null;
  return `${limpiar(key)}\u001f${v}`;
}

export interface TopicProject {
  id: string;
  created_at: string;
  topics: { key: string; value: string }[];
}
export type TopicStatus = "queued" | "over_cap";
export interface SelectedTopic {
  hash: string;
  key: string;
  value: string;
  projectIds: string[];
  status: TopicStatus;
}

/**
 * Tope de temas por usuario y semana (§2.2). Orden: `created_at` e `id` del proyecto, y dentro de cada uno el del archivo.
 * `already` trae lo ya decidido esta semana (hash → estado): se respeta, y los ya en cola ocupan cupo. Un tema nuevo
 * entra en cola solo si queda cupo. `hashOf` da el sha256 de la forma normalizada (el llamador lo calcula con crypto.subtle;
 * por defecto la propia forma normalizada hace de clave). `all` (extra del contrato) trae todos los temas únicos con su estado.
 */
export function selectTopics(
  projects: TopicProject[],
  already: Map<string, TopicStatus>,
  cap: number,
  hashOf: (norma: string) => string = (n) => n,
): { queued: Omit<SelectedTopic, "status">[]; overCap: string[]; all: SelectedTopic[] } {
  const orden = [...projects].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let usados = 0;
  for (const s of already.values()) if (s === "queued") usados++;
  const vistos = new Map<string, SelectedTopic>();
  for (const p of orden) {
    for (const t of p.topics) {
      const norma = normalizeTopic(t.key, t.value);
      if (norma === null) continue;
      const hash = hashOf(norma);
      const previo = vistos.get(hash);
      if (previo) {
        if (!previo.projectIds.includes(p.id)) previo.projectIds.push(p.id);
        continue;
      }
      let status = already.get(hash);
      if (!status) {
        status = usados < cap ? "queued" : "over_cap";
        if (status === "queued") usados++;
      }
      vistos.set(hash, { hash, key: t.key, value: t.value, projectIds: [p.id], status });
    }
  }
  const all = [...vistos.values()];
  return {
    queued: all.filter((t) => t.status === "queued").map(({ status: _s, ...resto }) => resto),
    overCap: all.filter((t) => t.status === "over_cap").map((t) => t.hash),
    all,
  };
}

// --- Precios y costos (§2.3, §10.1) ---

export interface RadarPrices {
  input_per_mtok: number;
  output_per_mtok: number;
  search: number;
}

const entero = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

/** `RADAR_PRICES`: JSON con tres enteros ≥ 0 en micro-USD; null si falta o es inválido (falla cerrada). */
export function parsePrices(raw: string | undefined): RadarPrices | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
    const o = v as Record<string, unknown>;
    if (!entero(o["input_per_mtok"]) || !entero(o["output_per_mtok"]) || !entero(o["search"])) return null;
    return { input_per_mtok: o["input_per_mtok"], output_per_mtok: o["output_per_mtok"], search: o["search"] };
  } catch {
    return null;
  }
}

function micros(input: number, output: number, searches: number, p: RadarPrices): number {
  const tokens = input * p.input_per_mtok + output * p.output_per_mtok;
  return Math.floor((tokens + 999_999) / 1_000_000) + searches * p.search; // ceil sin coma flotante
}

export const reservationMicros = (max: { input: number; output: number; searches: number }, p: RadarPrices): number =>
  micros(max.input, max.output, max.searches, p);

export const costMicros = (u: { input_tokens: number; output_tokens: number; web_searches: number }, p: RadarPrices): number =>
  micros(u.input_tokens, u.output_tokens, u.web_searches, p);

// --- Credencial de las rutas internas (§1.9, B1) ---

/**
 * `Authorization: Bearer <secreto>` contra `RADAR_SECRET` y `RADAR_SECRET_NEXT`. Las dos comparaciones corren siempre,
 * sobre los sha256 y en tiempo constante. Sin secreto configurado esa comparación no puede acertar.
 */
export async function verifyRadarSecret(header: string | null, env: Pick<Env, "RADAR_SECRET" | "RADAR_SECRET_NEXT">): Promise<boolean> {
  const m = header === null ? null : /^Bearer (.*)$/s.exec(header);
  const token = m?.[1] ?? "";
  const dado = await sha256Hex(token);
  const comparar = async (secreto: string | undefined) => {
    const valido = typeof secreto === "string" && secreto.length > 0;
    const esperado = await sha256Hex(valido ? secreto : "\u0000sin-secreto");
    return timingSafeEqual(dado, esperado) && valido;
  };
  const a = await comparar(env.RADAR_SECRET);
  const b = await comparar(env.RADAR_SECRET_NEXT);
  return token.length > 0 && (a || b);
}
