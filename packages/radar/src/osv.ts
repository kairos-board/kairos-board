// Cliente de OSV.dev: host fijo, 20 s de timeout, 5 MiB por respuesta y un reintento ante 429 o 5xx.
import { esperar, leerTexto, RadarError } from "./http.ts";

export const OSV_ORIGIN = "https://api.osv.dev";
export const MAX_RESPUESTA = 5 * 1024 * 1024;
const TIMEOUT_MS = 20_000;
const ESPERA_REINTENTO_MS = 5_000;

export const ID_VALIDO = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;

export interface PaqueteOsv { ecosystem: string; name: string; version: string | null }
export interface VulnOsv {
  id: string;
  aliases?: string[];
  summary?: string;
  published?: string;
  modified?: string;
  withdrawn?: string;
  severity?: { type?: string; score?: string }[];
  database_specific?: { severity?: unknown };
}
export interface ConsultaOsv { package: { ecosystem: string; name: string }; version?: string; page_token?: string }
export interface ResultadoOsv { vulns?: { id: string }[]; next_page_token?: string }

type Fetch = typeof fetch;

async function pedir(f: Fetch, ruta: string, init: RequestInit): Promise<unknown | null> {
  for (let intento = 0; intento < 2; intento++) {
    let reintentable = false;
    try {
      const res = await f(`${OSV_ORIGIN}${ruta}`, {
        ...init,
        headers: { "user-agent": "kairos-radar", ...(init.body ? { "content-type": "application/json" } : {}) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 404 && init.method === "GET") return null;
      if (res.status === 429 || res.status >= 500) {
        await res.body?.cancel().catch(() => undefined);
        reintentable = true;
        throw new RadarError("osv_unavailable", res.status);
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        throw new RadarError("osv_rejected", res.status);
      }
      return JSON.parse(await leerTexto(res, MAX_RESPUESTA));
    } catch (e) {
      const esRadar = e instanceof RadarError;
      if (esRadar && !reintentable) throw e; // 4xx o respuesta demasiado grande: sin reintento
      if (!esRadar && !(e instanceof SyntaxError)) reintentable = true; // red o timeout
      if (e instanceof SyntaxError) throw new RadarError("osv_bad_json");
      if (intento === 1 || !reintentable) throw esRadar ? e : new RadarError("osv_network");
      await esperar(ESPERA_REINTENTO_MS);
    }
  }
  throw new RadarError("osv_unavailable");
}

export async function queryBatch(f: Fetch, queries: ConsultaOsv[]): Promise<ResultadoOsv[]> {
  const r = (await pedir(f, "/v1/querybatch", { method: "POST", body: JSON.stringify({ queries }) })) as { results?: ResultadoOsv[] } | null;
  if (!r || !Array.isArray(r.results) || r.results.length !== queries.length) throw new RadarError("osv_bad_shape");
  return r.results;
}

/** Devuelve null si OSV no conoce el id (404). El id debe haberse validado antes. */
export async function getVuln(f: Fetch, id: string): Promise<VulnOsv | null> {
  if (!ID_VALIDO.test(id)) throw new RadarError("invalid_id");
  const r = await pedir(f, `/v1/vulns/${encodeURIComponent(id)}`, { method: "GET" });
  return r && typeof r === "object" ? (r as VulnOsv) : null;
}
