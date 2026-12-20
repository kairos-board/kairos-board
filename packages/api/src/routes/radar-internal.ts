// Rutas internas del radar (diseño h2-diseno.md §1.9, §2.2, §2.3 y §10). Solo las usa el workflow semanal.
import { isJsonContentType, readLimitedText } from "../body.js";
import type { Env } from "../env.js";
import { errorResponse, json, notFound } from "../errors.js";
import { sha256Hex } from "../crypto.js";
import {
  ACTIVE_WINDOW_MS, abandonStale, costMicros, finishRun, findRun, isoWeek, normalizeTopic, parsePrices, purge, reservationMicros, reserve, selectTopics, settle,
  verifyRadarSecret, type RadarPrices, type TopicStatus,
} from "../radar/index.js";
import type { Ctx, Handler } from "../router.js";

const MAX_INTERNAL_BODY_BYTES = 262_144; // 256 KiB
const VULN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;
const PROHIBIDOS = "\\u0000-\\u001F\\u007F-\\u009F\\u061C\\u200E\\u200F\\u2028\\u2029\\u202A-\\u202E\\u2066-\\u2069";
const PROHIBIDOS_RE = new RegExp(`[${PROHIBIDOS}]`);
const PROHIBIDOS_G = new RegExp(`[${PROHIBIDOS}]`, "g");
const ISO_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
const DEFAULT_CAP_MICROS = 2_000_000;
const DEFAULT_TOPICS_PER_USER = 15;
const MAX_HITS = 100;
const MAX_ERROR = 500;

const invalid = (message = "El cuerpo no es válido para esta ruta.") => errorResponse(422, "invalid_body", message);

/** Visible solo con RADAR_SECRET configurado y una cabecera Authorization; el resto es 404 (B1, B30). */
export const radarVisible = (ctx: Ctx): boolean =>
  typeof ctx.env.RADAR_SECRET === "string" && ctx.env.RADAR_SECRET !== "" && ctx.req.method !== "OPTIONS" && ctx.req.headers.has("Authorization");

/** Credencial primero; cualquier fallo es 404 para no revelar que la ruta existe (§10.4). */
export function conCredencial(h: Handler): Handler {
  return async (ctx, params) => {
    if (!(await verifyRadarSecret(ctx.req.headers.get("Authorization"), ctx.env))) return notFound();
    return h(ctx, params);
  };
}

type Cuerpo = { ok: true; value: Record<string, unknown> } | { ok: false; res: Response };

async function leerCuerpo(ctx: Ctx): Promise<Cuerpo> {
  if (!isJsonContentType(ctx.req.headers.get("Content-Type"))) {
    return { ok: false, res: errorResponse(415, "unsupported_media_type", "Envía el cuerpo con Content-Type: application/json.") };
  }
  const leido = await readLimitedText(ctx.req, MAX_INTERNAL_BODY_BYTES);
  if (!leido.ok) {
    return {
      ok: false,
      res: leido.reason === "too_large" ? errorResponse(413, "payload_too_large", "El cuerpo supera 256 KiB.") : errorResponse(400, "invalid_encoding", "El cuerpo no es UTF-8 válido."),
    };
  }
  try {
    const v: unknown = JSON.parse(leido.text);
    if (typeof v === "object" && v !== null && !Array.isArray(v)) return { ok: true, value: v as Record<string, unknown> };
  } catch {
    // cae abajo
  }
  return { ok: false, res: invalid() };
}

const soloClaves = (o: Record<string, unknown>, permitidas: string[]) => Object.keys(o).every((k) => permitidas.includes(k));
const enteroEn = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const entero = (v: string | undefined, porDefecto: number): number => {
  const n = v === undefined || !/^\d+$/.test(v) ? NaN : Number(v);
  return Number.isSafeInteger(n) ? n : porDefecto;
};

/** Inserta filas en trozos para no pasar de 100 parámetros por sentencia (D1). */
function insertarPorTrozos(db: D1Database, prefijo: string, sufijo: string, columnas: number, filas: unknown[][]): D1PreparedStatement[] {
  const porTrozo = Math.floor(100 / columnas);
  const marca = `(${Array.from({ length: columnas }, () => "?").join(",")})`;
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < filas.length; i += porTrozo) {
    const trozo = filas.slice(i, i + porTrozo);
    out.push(db.prepare(`${prefijo} VALUES ${trozo.map(() => marca).join(",")}${sufijo}`).bind(...trozo.flat()));
  }
  return out;
}

interface FilaProyecto {
  id: string;
  user_id: number;
  created_at: string;
  radar_enabled: number;
  radar_topics: string | null;
  activo: string | null;
}

function leerTemas(raw: string | null): { key: string; value: string }[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter((t): t is { key: string; value: string } => typeof t?.key === "string" && typeof t?.value === "string");
  } catch {
    return [];
  }
}

// --- POST /runs ---

export const crearCorrida: Handler = async (ctx) => {
  const { env, deps } = ctx;
  const c = await leerCuerpo(ctx);
  if (!c.ok) return c.res;
  const b = c.value;
  const kind = b["kind"];
  const force = b["force"];
  if ((kind !== "cve" && kind !== "news") || !soloClaves(b, ["kind", "force"]) || (force !== undefined && typeof force !== "boolean")) return invalid();

  const db = env.DB;
  const now = deps.now();
  const ahora = now.toISOString();
  const week = isoWeek(now);

  await abandonStale(db, kind, now);
  await purge(db, now);

  const enCurso = await db.prepare("SELECT 1 AS ok FROM radar_runs WHERE kind = ?1 AND status = 'running'").bind(kind).first();
  if (enCurso) return errorResponse(409, "run_running", `Hay una corrida ${kind} en curso.`);
  if (!force) {
    const hecha = await db.prepare("SELECT 1 AS ok FROM radar_runs WHERE kind = ?1 AND week = ?2 AND status = 'ok'").bind(kind, week).first();
    if (hecha) return errorResponse(409, "run_exists", `Ya hay una corrida ${kind} correcta esta semana; usa force para repetirla.`);
  }

  const limite = new Date(now.getTime() - ACTIVE_WINDOW_MS).toISOString();
  const tope = entero(env.RADAR_WEEKLY_CAP_MICROS, DEFAULT_CAP_MICROS);
  const presupuesto = db.prepare("INSERT OR IGNORE INTO radar_budget (week, cap_micros) VALUES (?1, ?2)").bind(week, tope);
  const activo = "COALESCE(last_seen_at, latest_received_at)";

  if (kind === "cve") {
    const fila = await db
      .prepare("INSERT INTO radar_runs (kind, week, started_at, status) VALUES ('cve', ?1, ?2, 'running') RETURNING id")
      .bind(week, ahora)
      .first<{ id: number }>();
    const runId = fila!.id;
    try {
      await db.batch([
        presupuesto,
        db
          .prepare(
            `INSERT INTO radar_run_projects (run_id, project_id, status, deps_json)
             SELECT ?1, id,
               CASE WHEN radar_enabled = 0 THEN 'off' WHEN radar_deps IS NULL THEN 'no_deps'
                    WHEN ${activo} IS NULL OR ${activo} < ?2 THEN 'inactive' ELSE 'ok' END,
               CASE WHEN radar_enabled = 1 AND radar_deps IS NOT NULL AND ${activo} >= ?2 THEN radar_deps END
             FROM projects`,
          )
          .bind(runId, limite),
      ]);
      const filas = await db.prepare("SELECT deps_json FROM radar_run_projects WHERE run_id = ?1 AND status = 'ok'").bind(runId).all<{ deps_json: string }>();
      const vistos = new Map<string, { ecosystem: string; name: string; version: string | null }>();
      for (const f of filas.results) {
        let lista: unknown;
        try {
          lista = JSON.parse(f.deps_json);
        } catch {
          continue;
        }
        if (!Array.isArray(lista)) continue;
        for (const d of lista) {
          if (typeof d?.ecosystem !== "string" || typeof d?.name !== "string") continue;
          const version = typeof d.version === "string" && d.version !== "" ? d.version : null;
          vistos.set(`${d.ecosystem}\u0000${d.name}\u0000${version ?? ""}`, { ecosystem: d.ecosystem, name: d.name, version });
        }
      }
      return json(201, { run_id: runId, week, packages: [...vistos.values()] });
    } catch (e) {
      await db.prepare("UPDATE radar_runs SET status = 'failed', finished_at = ?2 WHERE id = ?1").bind(runId, ahora).run();
      throw e;
    }
  }

  // news: tope de temas por usuario (§2.2), decidido aquí con lo ya usado esta semana.
  const cap = entero(env.RADAR_TOPICS_PER_USER_WEEK, DEFAULT_TOPICS_PER_USER);
  const proyectos = (
    await db
      .prepare(`SELECT id, user_id, created_at, radar_enabled, radar_topics, ${activo} AS activo FROM projects ORDER BY created_at, id`)
      .all<FilaProyecto>()
  ).results;
  const previos = (await db.prepare("SELECT user_id, topic_hash, status FROM radar_topic_usage WHERE week = ?1").bind(week).all<{ user_id: number; topic_hash: string; status: TopicStatus }>()).results;

  const estadoProyecto = new Map<string, string>();
  const filasUso: unknown[][] = [];
  const enCola = new Map<string, { topic_id: string; key: string; value: string }>();
  let sobrantes = 0;
  const porUsuario = new Map<number, FilaProyecto[]>();
  for (const p of proyectos) {
    if (p.radar_enabled !== 1) estadoProyecto.set(p.id, "off");
    else if (p.activo === null || p.activo < limite) estadoProyecto.set(p.id, "inactive");
    else porUsuario.set(p.user_id, [...(porUsuario.get(p.user_id) ?? []), p]);
  }
  // sha256 de cada tema normalizado, calculado aquí con crypto.subtle (selectTopics es síncrona).
  const hashes = new Map<string, string>();
  for (const p of proyectos) {
    for (const t of leerTemas(p.radar_topics)) {
      const norma = normalizeTopic(t.key, t.value);
      if (norma !== null && !hashes.has(norma)) hashes.set(norma, await sha256Hex(norma));
    }
  }
  for (const [userId, lista] of porUsuario) {
    const ya = new Map<string, TopicStatus>(previos.filter((u) => u.user_id === userId).map((u) => [u.topic_hash, u.status]));
    const sel = selectTopics(lista.map((p) => ({ id: p.id, created_at: p.created_at, topics: leerTemas(p.radar_topics) })), ya, cap, (n) => hashes.get(n)!);
    const estadoPorTema = new Map(sel.all.map((t) => [t.hash, t.status]));
    for (const t of sel.all) {
      filasUso.push([userId, week, t.hash, t.status, t.projectIds[0]]);
      if (t.status === "queued" && !enCola.has(t.hash)) enCola.set(t.hash, { topic_id: t.hash, key: t.key, value: t.value });
      if (t.status === "over_cap") sobrantes++;
    }
    for (const p of lista) {
      const estados = new Set(sel.all.filter((t) => t.projectIds.includes(p.id)).map((t) => estadoPorTema.get(t.hash)));
      estadoProyecto.set(p.id, estados.has("queued") ? "ok" : estados.has("over_cap") ? "over_cap" : "no_topics");
    }
  }

  const fila = await db
    .prepare("INSERT INTO radar_runs (kind, week, started_at, status, topics_queried, topics_over_cap) VALUES ('news', ?1, ?2, 'running', ?3, ?4) RETURNING id")
    .bind(week, ahora, enCola.size, sobrantes)
    .first<{ id: number }>();
  const runId = fila!.id;
  try {
    await db.batch([
      presupuesto,
      ...insertarPorTrozos(db, "INSERT OR IGNORE INTO radar_topic_usage (user_id, week, topic_hash, status, project_id)", "", 5, filasUso),
      ...insertarPorTrozos(db, "INSERT INTO radar_run_projects (run_id, project_id, status)", "", 3, [...estadoProyecto].map(([id, st]) => [runId, id, st])),
    ]);
  } catch (e) {
    await db.prepare("UPDATE radar_runs SET status = 'failed', finished_at = ?2 WHERE id = ?1").bind(runId, ahora).run();
    throw e;
  }
  // topic_id opaco y propio de la corrida: sha256(run_id + tema).
  const topics = await Promise.all([...enCola.entries()].map(async ([hash, t]) => ({ ...t, topic_id: await sha256Hex(`${runId}\u001f${hash}`) })));
  return json(201, { run_id: runId, week, topics });
};

// --- POST /runs/:id/cve ---

const texto = (v: unknown, max: number): v is string => typeof v === "string" && v.length >= 1 && v.length <= max && !PROHIBIDOS_RE.test(v);
const idValido = (v: unknown): v is string => typeof v === "string" && VULN_ID_RE.test(v);
const fechaValida = (v: unknown): v is string => typeof v === "string" && ISO_RE.test(v) && Number.isFinite(Date.parse(v));
/** Texto opcional: si no cumple (largo, control, bidi) se descarta (B24). `undefined` = tipo inválido. */
const textoOpcional = (v: unknown, max: number): string | null | undefined =>
  v === undefined || v === null ? null : typeof v !== "string" ? undefined : v.length <= max && !PROHIBIDOS_RE.test(v) ? v : null;

interface Hit {
  vuln_id: string;
  ecosystem: string;
  package: string;
  version: string;
}
interface Vuln {
  id: string;
  aliases: string[];
  summary: string | null;
  severity: string | null;
  published: string | null;
  modified: string | null;
}

function validarCve(b: Record<string, unknown>): { hits: Hit[]; vulns: Vuln[] } | null {
  if (!soloClaves(b, ["hits", "vulns"]) || !Array.isArray(b["hits"]) || !Array.isArray(b["vulns"])) return null;
  if (b["hits"].length > MAX_HITS || b["vulns"].length > MAX_HITS) return null;
  const hits: Hit[] = [];
  for (const h of b["hits"] as unknown[]) {
    if (typeof h !== "object" || h === null || Array.isArray(h)) return null;
    const o = h as Record<string, unknown>;
    if (!soloClaves(o, ["vuln_id", "ecosystem", "package", "version"])) return null;
    const v = o["version"];
    if (!idValido(o["vuln_id"]) || (o["ecosystem"] !== "npm" && o["ecosystem"] !== "PyPI") || !texto(o["package"], 214)) return null;
    if (!(v === null || v === undefined || (typeof v === "string" && v.length <= 128 && !PROHIBIDOS_RE.test(v)))) return null;
    hits.push({ vuln_id: o["vuln_id"], ecosystem: o["ecosystem"], package: o["package"], version: v ?? "" });
  }
  const vulns: Vuln[] = [];
  for (const x of b["vulns"] as unknown[]) {
    if (typeof x !== "object" || x === null || Array.isArray(x)) return null;
    const o = x as Record<string, unknown>;
    if (!soloClaves(o, ["id", "aliases", "summary", "severity", "published", "modified"])) return null;
    const aliases = o["aliases"];
    if (!idValido(o["id"]) || !Array.isArray(aliases) || aliases.length > 20 || !aliases.every(idValido)) return null;
    const summary = textoOpcional(o["summary"], 500);
    const severity = textoOpcional(o["severity"], 100);
    if (summary === undefined || severity === undefined) return null;
    const fechas: (string | null)[] = [];
    for (const k of ["published", "modified"]) {
      const f = o[k];
      if (f === undefined || f === null) fechas.push(null);
      else if (fechaValida(f)) fechas.push(f);
      else return null;
    }
    vulns.push({ id: o["id"], aliases: aliases as string[], summary, severity, published: fechas[0]!, modified: fechas[1]! });
  }
  return { hits, vulns };
}

function leerId(params: string[]): number | null {
  const n = Number(params[0]);
  return Number.isSafeInteger(n) ? n : null;
}

export const recibirCve: Handler = async (ctx, params) => {
  const db = ctx.env.DB;
  const runId = leerId(params);
  const run = runId === null ? null : await findRun(db, runId);
  if (!run || run.kind !== "cve") return notFound();
  if (run.status !== "running") return errorResponse(409, "run_closed", "La corrida ya terminó.");
  const c = await leerCuerpo(ctx);
  if (!c.ok) return c.res;
  const v = validarCve(c.value);
  if (!v) return invalid("El cuerpo de /cve no cumple el formato: hits y vulns, con ids válidos, 100 elementos como máximo y sin campos extra.");

  // Reparto (A1): solo vale un paquete que alguno de los proyectos de la corrida use.
  const usados = await db
    .prepare(
      `SELECT DISTINCT json_extract(j.value, '$.ecosystem') AS e, json_extract(j.value, '$.name') AS n, COALESCE(json_extract(j.value, '$.version'), '') AS v
       FROM radar_run_projects rp, json_each(rp.deps_json) j WHERE rp.run_id = ?1 AND rp.status = 'ok'`,
    )
    .bind(run.id)
    .all<{ e: string; n: string; v: string }>();
  const conjunto = new Set(usados.results.map((u) => `${u.e}\u0000${u.n}\u0000${u.v}`));
  const buenos = v.hits.filter((h) => conjunto.has(`${h.ecosystem}\u0000${h.package}\u0000${h.version}`));
  if (v.hits.length > 0 && buenos.length === 0) {
    return errorResponse(422, "no_matching_packages", "Ningún hit corresponde a paquetes de esta corrida.");
  }
  if (buenos.length > 0) {
    const ids = new Set(buenos.map((h) => h.vuln_id));
    const ahora = ctx.deps.now().toISOString();
    await db.batch([
      ...insertarPorTrozos(db, "INSERT OR IGNORE INTO radar_cve_hits (run_id, ecosystem, package, version, vuln_id)", "", 5, buenos.map((h) => [run.id, h.ecosystem, h.package, h.version, h.vuln_id])),
      ...insertarPorTrozos(
        db,
        "INSERT INTO osv_vulns (id, aliases, summary, severity, published, modified, fetched_at)",
        " ON CONFLICT (id) DO UPDATE SET aliases = excluded.aliases, summary = excluded.summary, severity = excluded.severity, published = excluded.published, modified = excluded.modified, fetched_at = excluded.fetched_at",
        7,
        v.vulns.filter((x) => ids.has(x.id)).map((x) => [x.id, JSON.stringify(x.aliases), x.summary, x.severity, x.published, x.modified, ahora]),
      ),
    ]);
  }
  return json(200, { accepted: buenos.length, discarded: v.hits.length - buenos.length });
};

// --- POST /runs/:id/reserve y /charge ---

function preciosOFalla(env: Env): RadarPrices | Response {
  return parsePrices(env.RADAR_PRICES) ?? errorResponse(503, "prices_unavailable", "Los precios del radar no están disponibles.");
}

export const reservar: Handler = async (ctx, params) => {
  const db = ctx.env.DB;
  const runId = leerId(params);
  const run = runId === null ? null : await findRun(db, runId);
  if (!run || run.kind !== "news") return notFound();
  if (run.status !== "running") return errorResponse(409, "run_closed", "La corrida ya terminó.");
  const c = await leerCuerpo(ctx);
  if (!c.ok) return c.res;
  const b = c.value;
  const [i, o, s] = [b["max_input_tokens"], b["max_output_tokens"], b["max_web_searches"]];
  if (!soloClaves(b, ["max_input_tokens", "max_output_tokens", "max_web_searches"]) || !enteroEn(i, 0, 200_000) || !enteroEn(o, 0, 200_000) || !enteroEn(s, 0, 20)) {
    return invalid("Las cantidades máximas deben ser enteros: tokens de 0 a 200 000 y búsquedas de 0 a 20.");
  }
  const precios = preciosOFalla(ctx.env);
  if (precios instanceof Response) return precios;
  const amount = reservationMicros({ input: i, output: o, searches: s }, precios);
  await db
    .prepare("INSERT OR IGNORE INTO radar_budget (week, cap_micros) VALUES (?1, ?2)")
    .bind(run.week, entero(ctx.env.RADAR_WEEKLY_CAP_MICROS, DEFAULT_CAP_MICROS))
    .run();
  const id = await reserve(db, run.id, run.week, amount, ctx.deps.now().toISOString());
  if (id === null) return errorResponse(409, "budget_exhausted", "Se alcanzó el presupuesto de la semana.");
  return json(201, { reservation_id: id, amount_micros: amount });
};

export const cobrar: Handler = async (ctx, params) => {
  const db = ctx.env.DB;
  const runId = leerId(params);
  const run = runId === null ? null : await findRun(db, runId);
  if (!run) return notFound();
  const c = await leerCuerpo(ctx);
  if (!c.ok) return c.res;
  const b = c.value;
  const MAX = 1_000_000_000;
  if (
    !soloClaves(b, ["reservation_id", "input_tokens", "output_tokens", "web_searches"]) ||
    !enteroEn(b["reservation_id"], 1, Number.MAX_SAFE_INTEGER) || !enteroEn(b["input_tokens"], 0, MAX) || !enteroEn(b["output_tokens"], 0, MAX) || !enteroEn(b["web_searches"], 0, MAX)
  ) {
    return invalid("El cobro necesita reservation_id, input_tokens, output_tokens y web_searches, todos enteros no negativos.");
  }
  const precios = preciosOFalla(ctx.env);
  if (precios instanceof Response) return precios;
  const uso = { input_tokens: b["input_tokens"], output_tokens: b["output_tokens"], web_searches: b["web_searches"] };
  const costo = costMicros(uso, precios);
  const r = await settle(db, run.id, b["reservation_id"], costo, uso, ctx.deps.now().toISOString());
  if (r === "not_found") return notFound();
  if (r === "settled") return errorResponse(409, "already_settled", "Esa reserva ya se liquidó.");
  const gasto = await db.prepare("SELECT spent_micros FROM radar_budget WHERE week = ?1").bind(run.week).first<{ spent_micros: number }>();
  return json(200, { cost_usd_micros: costo, spent_micros: gasto?.spent_micros ?? costo });
};

// --- POST /runs/:id/finish ---

const ESTADOS_FINALES = ["ok", "failed", "stopped_budget"];

export const terminar: Handler = async (ctx, params) => {
  const db = ctx.env.DB;
  const runId = leerId(params);
  const run = runId === null ? null : await findRun(db, runId);
  if (!run) return notFound();
  const c = await leerCuerpo(ctx);
  if (!c.ok) return c.res;
  const b = c.value;
  const queries = b["osv_queries"];
  const error = b["error"];
  if (
    !soloClaves(b, ["status", "osv_queries", "error"]) || typeof b["status"] !== "string" || !ESTADOS_FINALES.includes(b["status"]) ||
    (queries !== undefined && !enteroEn(queries, 0, 1_000_000)) || (error !== undefined && error !== null && typeof error !== "string")
  ) {
    return invalid("finish admite status (ok, failed o stopped_budget), osv_queries (entero) y error (texto).");
  }
  const ahora = ctx.deps.now();
  const limpio = typeof error === "string" ? error.replace(PROHIBIDOS_G, " ").slice(0, MAX_ERROR) : null;
  const cerrada = await finishRun(db, run.id, { status: b["status"], osvQueries: queries ?? null, error: limpio }, ahora.toISOString());
  if (!cerrada) return errorResponse(409, "run_closed", "La corrida ya terminó.");
  await purge(db, ahora);
  return json(200, { ok: true });
};
