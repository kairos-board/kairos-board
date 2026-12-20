// kairos.json: lectura, validación y escritura, puro (diseño §1.3, §1.4 y §1.9; decisiones 10 y 16).
import { posix } from "node:path";
import type { Detail } from "@kairos-board/roadmap";
import { jsonErrorOffset, lineColumn } from "./json.js";
import { PROJECT_ID_RE, parseServer } from "./server.js";
import { CONTROL, codePointLength, sanitize } from "./text.js";

export interface KairosConfig {
  version: 1;
  tracks: string[];
  detail: Detail;
  /** URL del servidor ya normalizada (sin `/` final). Si falta, se usa DEFAULT_SERVER (H1, §5.2). */
  server?: string;
  project_id?: string;
  /** Radar (H2). Solo está si kairos.json lo trae; sin él, las dependencias se leen (`deps` por defecto es true). */
  radar?: { deps: boolean };
}

export const CONFIG_FILE = "kairos.json";
export const MAX_TRACKS = 20;
export const DEFAULT_CONFIG: KairosConfig = { version: 1, tracks: ["ROADMAP.md"], detail: "summary" };

/** Configuración inválida (salida 1). El mensaje va sin el prefijo «Error: » (decisión 7). */
export class ConfigError extends Error {
  override name = "ConfigError";
}

/** Claves de H1: no se revisan como secretos (`project_id` contiene «id») y se validan aparte (§5.2). */
const RESERVADAS = new Set(["server", "project_id"]);
const CONOCIDAS = new Set(["version", "tracks", "detail", "radar"]);
const CLAVES_RADAR = new Set(["deps"]);

export const RADAR_ERROR = '«radar» en kairos.json debe ser un objeto, por ejemplo {"deps": false}.';
export const RADAR_DEPS_ERROR = "«radar.deps» en kairos.json debe ser true o false.";

export const SERVER_ERROR =
  "«server» en kairos.json debe ser una URL https:// sin usuario, query ni fragmento (o http://localhost para pruebas).";
export const PROJECT_ID_ERROR =
  "«project_id» en kairos.json no es válido: copia el id que muestra el tablero (p_ y 16 caracteres).";
const SEGMENTOS_SECRETOS = new Set(["token", "secret", "password", "passwd", "key", "apikey", "credential", "credentials"]);

/**
 * Una clave es secreta si alguno de sus segmentos (camelCase, `_`, `-`) es una palabra de secreto (decisión 16).
 * `apiKey` → api·key; `GitHubToken` → git·hub·token; `KEY` → key. `keywords` y `monkey` no lo son.
 */
export function isSecretKey(key: string): boolean {
  const segmentos = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[\s_\-.]+/)
    .filter((s) => s !== "")
    .map((s) => s.toLowerCase());
  return segmentos.some((s) => SEGMENTOS_SECRETOS.has(s));
}

/**
 * Normaliza una ruta de pista (§1.3). Devuelve null si no cumple `$defs/path` del schema: vacía, absoluta,
 * con `\`, con `..` en cualquier lugar (también dentro de un nombre, como exige el patrón) o de más de 300
 * caracteres. `..` se rechaza antes de normalizar (decisión 10). También se rechazan los caracteres de control.
 */
export function normalizeTrackPath(p: string): string | null {
  if (p === "" || p.startsWith("/") || p.includes("\\") || p.includes("..") || CONTROL.test(p)) return null;
  const n = posix.normalize(p);
  if (n === "." || n.startsWith("/") || n.endsWith("/") || n.includes("..")) return null;
  if (codePointLength(n) > 300) return null;
  return n;
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Lee kairos.json. Lanza ConfigError; `notes` son avisos (sin prefijo). */
export function parseConfig(text: string): { config: KairosConfig; notes: string[] } {
  const limpio = text.replace(/^\uFEFF/, "");
  let dato: unknown;
  try {
    dato = JSON.parse(limpio);
  } catch {
    // Solo la posición: el mensaje de V8 repite un fragmento del archivo, que podría ser un secreto (B5).
    const { line, column } = lineColumn(limpio, jsonErrorOffset(limpio) ?? 0);
    throw new ConfigError(`kairos.json no es JSON válido (línea ${line}, columna ${column}).`);
  }
  if (!esObjeto(dato)) throw new ConfigError("kairos.json debe ser un objeto JSON.");

  // Los secretos primero: nunca se dice el valor, solo el nombre de la clave.
  for (const clave of Object.keys(dato)) {
    if (!RESERVADAS.has(clave) && isSecretKey(clave)) {
      throw new ConfigError(
        `kairos.json tiene la clave «${sanitize(clave)}». Los secretos no van en kairos.json porque se versiona; quítala.`,
      );
    }
  }

  const radarCrudo = dato["radar"];
  if (esObjeto(radarCrudo)) {
    for (const clave of Object.keys(radarCrudo)) {
      if (isSecretKey(clave)) {
        throw new ConfigError(
          `kairos.json tiene la clave «${sanitize(clave)}». Los secretos no van en kairos.json porque se versiona; quítala.`,
        );
      }
    }
  }

  const version = dato["version"];
  if (version !== 1) {
    const mostrado = version === undefined ? "sin valor" : sanitize(JSON.stringify(version));
    throw new ConfigError(`kairos.json tiene «version» ${mostrado}; esta versión del CLI entiende la 1.`);
  }

  let tracks = [...DEFAULT_CONFIG.tracks];
  if ("tracks" in dato) {
    const lista = dato["tracks"];
    if (!Array.isArray(lista) || lista.length < 1 || lista.length > MAX_TRACKS) {
      throw new ConfigError(`«tracks» en kairos.json debe ser una lista de 1 a ${MAX_TRACKS} rutas.`);
    }
    tracks = [];
    for (const ruta of lista as unknown[]) {
      const n = typeof ruta === "string" ? normalizeTrackPath(ruta) : null;
      if (n === null) {
        const mostrada = typeof ruta === "string" ? ruta : JSON.stringify(ruta);
        throw new ConfigError(
          `la ruta «${sanitize(mostrada)}» de kairos.json no es válida: debe ser relativa a la raíz del proyecto, con «/» y sin «..».`,
        );
      }
      if (tracks.includes(n)) throw new ConfigError(`la pista «${sanitize(n)}» aparece más de una vez en kairos.json.`);
      tracks.push(n);
    }
  }

  let detail: Detail = DEFAULT_CONFIG.detail;
  if ("detail" in dato) {
    const d = dato["detail"];
    if (d !== "summary" && d !== "full") throw new ConfigError('«detail» en kairos.json debe ser "summary" o "full".');
    detail = d;
  }

  const config: KairosConfig = { version: 1, tracks, detail };
  if ("server" in dato) {
    const s = dato["server"];
    const r = typeof s === "string" ? parseServer(s) : { ok: false as const };
    if (!r.ok) throw new ConfigError(SERVER_ERROR);
    config.server = r.url;
  }
  if ("project_id" in dato) {
    const id = dato["project_id"];
    if (typeof id !== "string" || !PROJECT_ID_RE.test(id)) throw new ConfigError(PROJECT_ID_ERROR);
    config.project_id = id;
  }

  const notes = Object.keys(dato)
    .filter((k) => !CONOCIDAS.has(k) && !RESERVADAS.has(k))
    .map((k) => `clave desconocida en kairos.json: «${sanitize(k)}». Se ignora.`);
  if ("radar" in dato) {
    if (!esObjeto(radarCrudo)) throw new ConfigError(RADAR_ERROR);
    let deps = true;
    if ("deps" in radarCrudo) {
      const d = radarCrudo["deps"];
      if (typeof d !== "boolean") throw new ConfigError(RADAR_DEPS_ERROR);
      deps = d;
    }
    config.radar = { deps };
    for (const k of Object.keys(radarCrudo)) {
      if (!CLAVES_RADAR.has(k)) notes.push(`clave desconocida en kairos.json: «radar.${sanitize(k)}». Se ignora.`);
    }
  }

  return { config, notes };
}

/** Lee el objeto crudo de kairos.json (ya validado con parseConfig) para reescribirlo conservando sus claves. */
export function parseConfigObject(text: string): Record<string, unknown> {
  const dato: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
  if (!esObjeto(dato)) throw new ConfigError("kairos.json debe ser un objeto JSON.");
  return dato;
}

/**
 * Reescribe kairos.json conservando todas las claves y su orden (§5.4 paso 6). Una clave nueva va al final
 * (decisión 6); `null` en el parche quita la clave. 2 espacios y salto final, como serializeConfig.
 */
export function serializeConfigPreserving(
  original: Record<string, unknown>,
  patch: { server?: string | null; project_id?: string },
): string {
  const salida: Record<string, unknown> = { ...original };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (v === null) delete salida[k];
    else salida[k] = v;
  }
  return JSON.stringify(salida, null, 2) + "\n";
}

/** `JSON.stringify` con 2 espacios y salto final, en el orden version, tracks, detail. */
export function serializeConfig(config: KairosConfig): string {
  const ordenado = { version: config.version, tracks: config.tracks, detail: config.detail };
  return JSON.stringify(ordenado, null, 2) + "\n";
}
