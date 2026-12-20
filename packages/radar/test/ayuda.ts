// Utilidades de las pruebas del workflow del radar. Nunca hay red real: todo pasa por un fetch falso.
// Fuente: .claude/disenos/h2-diseno.md §1.7 (flujo y OSV), §1.8 (logs) y §4 (W1–W9, S4).
import { vi } from "vitest";

export const API_BASE = "https://kairos.example/api/v1";
export const SECRETO = "secreto-del-workflow-0123456789";
export const AHORA = new Date("2026-12-21T06:00:00.000Z");
export const RUN_ID = 7;
export const SEMANA = "2026-W52";

export interface Paquete { ecosystem: "npm" | "PyPI"; name: string; version: string | null }
export interface VulnOsv {
  id: string;
  aliases?: string[];
  summary?: string;
  published?: string;
  modified?: string;
  withdrawn?: string;
  database_specific?: { severity?: string };
}
export interface Llamada { url: string; method: string; headers: Headers; body: any; texto: string }

export interface Escenario {
  /** Paquetes que devuelve POST /internal/radar/runs. */
  paquetes: Paquete[];
  /** Vulns por clave "ecosystem/name@version" (version "" si es null). Lo que devuelve querybatch. */
  vulnsPorPaquete?: Record<string, string[]>;
  /** Páginas siguientes: clave de paquete → lista de páginas [{ids, next?}] tras la primera. */
  paginas?: Record<string, string[][]>;
  /** Detalle de cada vuln por id. */
  detalle?: Record<string, VulnOsv>;
  /** Respuestas del querybatch: se aplica por llamada (1-based). Devuelve un status de error o null. */
  falloBatch?: (n: number) => number | null;
  /** Respuesta del servidor propio a POST /runs (por defecto 201). */
  estadoRuns?: number;
}

export const clave = (p: Paquete) => `${p.ecosystem}/${p.name}@${p.version ?? ""}`;

/** fetch falso que habla con el servidor interno y con OSV. Registra todas las llamadas. */
export function fetchFalso(e: Escenario) {
  const llamadas: Llamada[] = [];
  let batches = 0;
  const f = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(entrada as RequestInfo, init);
    const texto = req.method === "GET" ? "" : await req.text();
    let body: any = null;
    try {
      body = texto ? JSON.parse(texto) : null;
    } catch {
      body = null;
    }
    llamadas.push({ url: req.url, method: req.method, headers: req.headers, body, texto });
    const u = new URL(req.url);
    const json = (o: unknown, status = 200) => Response.json(o, { status });

    if (u.origin === new URL(API_BASE).origin) {
      if (u.pathname.endsWith("/internal/radar/runs") && req.method === "POST") {
        if ((e.estadoRuns ?? 201) !== 201) return json({ error: { code: "run_exists", message: "x" } }, e.estadoRuns);
        return json({ run_id: RUN_ID, week: SEMANA, packages: e.paquetes }, 201);
      }
      if (u.pathname.endsWith(`/runs/${RUN_ID}/cve`)) return json({ accepted: body?.hits?.length ?? 0, discarded: 0 });
      if (u.pathname.endsWith(`/runs/${RUN_ID}/finish`)) return json({});
      return json({ error: { code: "not_found", message: "x" } }, 404);
    }
    if (u.origin === "https://api.osv.dev") {
      if (u.pathname === "/v1/querybatch") {
        batches++;
        const fallo = e.falloBatch?.(batches);
        if (fallo) return new Response("boom", { status: fallo });
        const results = (body.queries as any[]).map((q) => {
          const k = clave({ ecosystem: q.package.ecosystem, name: q.package.name, version: q.version ?? null });
          if (q.page_token) {
            const idx = Number(String(q.page_token).replace("pt", "")); // pt1 → segunda página
            const pagina = e.paginas?.[k]?.[idx - 1] ?? [];
            const hayMas = (e.paginas?.[k]?.length ?? 0) > idx;
            return { vulns: pagina.map((id) => ({ id, modified: "2026-12-01T00:00:00Z" })), ...(hayMas ? { next_page_token: `pt${idx + 1}` } : {}) };
          }
          const ids = e.vulnsPorPaquete?.[k] ?? [];
          const hayMas = (e.paginas?.[k]?.length ?? 0) > 0;
          return { ...(ids.length ? { vulns: ids.map((id) => ({ id, modified: "2026-12-01T00:00:00Z" })) } : {}), ...(hayMas ? { next_page_token: "pt1" } : {}) };
        });
        return json({ results });
      }
      const m = /^\/v1\/vulns\/(.+)$/.exec(u.pathname);
      if (m) {
        const id = decodeURIComponent(m[1]!);
        const d = e.detalle?.[id];
        return d ? json(d) : json({ code: 5, message: "Bug not found." }, 404);
      }
    }
    return new Response("no permitido en la prueba", { status: 599 });
  }) as typeof fetch;
  return { fetch: f, llamadas, get lotes() { return batches; } };
}

export function entradas(logs: string[] = []) {
  return { log: (s: string) => void logs.push(s), logs };
}

export async function importarCve() {
  return import("../src/cve.js");
}

export async function correr(e: Escenario, logs: string[] = [], extra: { now?: () => Date } = {}) {
  const { runCve } = await importarCve();
  const falso = fetchFalso(e);
  const resultado = await runCve({ fetch: falso.fetch, now: extra.now ?? (() => AHORA), apiBase: API_BASE, secret: SECRETO, log: (s: string) => void logs.push(s) });
  return { resultado, ...falso, logs };
}

/** Corre runCve avanzando el reloj falso para saltar la espera de reintento (5 s). */
export async function correrConReintentos(e: Escenario, logs: string[] = []) {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  try {
    const { runCve } = await importarCve();
    const falso = fetchFalso(e);
    const p = runCve({ fetch: falso.fetch, now: () => AHORA, apiBase: API_BASE, secret: SECRETO, log: (s: string) => void logs.push(s) });
    for (let i = 0; i < 6; i++) await vi.advanceTimersByTimeAsync(5_000);
    const resultado = await p;
    return { resultado, ...falso, logs };
  } finally {
    vi.useRealTimers();
  }
}

export const finishDe = (ll: Llamada[]) => ll.filter((l) => l.url.endsWith(`/runs/${RUN_ID}/finish`));
export const cveDe = (ll: Llamada[]) => ll.filter((l) => l.url.endsWith(`/runs/${RUN_ID}/cve`));
export const batchesDe = (ll: Llamada[]) => ll.filter((l) => l.url === "https://api.osv.dev/v1/querybatch");
export const detallesDe = (ll: Llamada[]) => ll.filter((l) => l.url.startsWith("https://api.osv.dev/v1/vulns/"));

export const hace = (dias: number) => new Date(AHORA.getTime() - dias * 86_400_000).toISOString();
export const paq = (i: number): Paquete => ({ ecosystem: "npm", name: `paquete-${String(i).padStart(4, "0")}`, version: "1.0.0" });
export const vulnSimple = (id: string, extra: Partial<VulnOsv> = {}): VulnOsv => ({
  id,
  aliases: ["CVE-2026-0001"],
  summary: "Resumen de ejemplo.",
  published: hace(10),
  modified: hace(5),
  database_specific: { severity: "HIGH" },
  ...extra,
});
