// Utilidades de las pruebas del radar H2 (diseño h2-diseno.md §1.6–§1.10, §2, §3 y §4). No es un archivo de pruebas.
// Todo valor esperado sale del diseño, no del código.
import { AHORA, DB, DIA_MS, crearProyecto, crearUsuario, entorno, limpiar, pedir, snapshotS, type OpcionesPeticion } from "./ayuda.js";

export const SECRETO = "radar-secreto-de-prueba-0123456789";
export const SECRETO_NEXT = "radar-secreto-siguiente-9876543210";

/**
 * Precios de ejemplo en micro-USD (enteros). FORMA PROPUESTA de RADAR_PRICES (el diseño no la fija; ver informe):
 * JSON con micro-USD por millón de tokens de entrada y de salida, y por búsqueda web.
 * Con estos valores: 1 token de entrada = 1 micro, 1 de salida = 5 micros, 1 búsqueda = 10 000 micros.
 */
export const PRECIOS = { input_per_mtok: 1_000_000, output_per_mtok: 5_000_000, search: 10_000 };

/** Máximos de una reserva de ejemplo: 1000·1 + 500·5 + 2·10 000 = 23 500 micros. */
export const MAXIMOS = { max_input_tokens: 1000, max_output_tokens: 500, max_web_searches: 2 };
export const MONTO_RESERVA = 23_500;

export const ENV_RADAR = {
  RADAR_SECRET: SECRETO,
  RADAR_PRICES: JSON.stringify(PRECIOS),
  RADAR_WEEKLY_CAP_MICROS: "2000000",
  RADAR_TOPICS_PER_USER_WEEK: "15",
};

/** Semana ISO de AHORA (miércoles 2026-12-16): el lunes 14 empieza la W51 (la W01 de 2026 empieza el 2025-12-29). */
export const SEMANA = "2026-W51";

export async function limpiarRadar(): Promise<void> {
  await DB.batch([
    DB.prepare("DELETE FROM radar_reservations"),
    DB.prepare("DELETE FROM radar_cve_hits"),
    DB.prepare("DELETE FROM radar_run_projects"),
    DB.prepare("DELETE FROM radar_topic_usage"),
    DB.prepare("DELETE FROM radar_runs"),
    DB.prepare("DELETE FROM radar_budget"),
    DB.prepare("DELETE FROM osv_vulns"),
  ]);
  await limpiar();
}

export interface OpcionesInterno {
  secreto?: string | null;
  body?: unknown;
  method?: string;
  env?: Record<string, string | undefined>;
  headers?: Record<string, string>;
  ahora?: Date;
}

/** Petición a /api/v1/internal/radar/<ruta> con el secreto del workflow. */
export async function interno(ruta: string, o: OpcionesInterno = {}): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(o.headers ?? {}) };
  const secreto = o.secreto === undefined ? SECRETO : o.secreto;
  if (secreto !== null) headers["Authorization"] = `Bearer ${secreto}`;
  const op: OpcionesPeticion = { method: o.method ?? "POST", headers, env: { ...ENV_RADAR, ...(o.env ?? {}) } as never };
  if (o.body !== undefined) op.body = typeof o.body === "string" ? o.body : JSON.stringify(o.body);
  if (o.ahora) op.ahora = o.ahora;
  return pedir(`/internal/radar/${ruta}`, op);
}

export const entornoRadar = (extra: Record<string, string | undefined> = {}) => entorno({ ...ENV_RADAR, ...extra } as never);

export interface Dep { ecosystem: "npm" | "PyPI"; name: string; version: string | null; dev?: boolean }
export const dep = (name: string, version: string | null = "1.0.0", ecosystem: "npm" | "PyPI" = "npm"): Dep => ({ ecosystem, name, version, dev: false });

export interface Tema { key: string; value: string }

/** Proyecto con el radar encendido y los datos derivados puestos a mano en D1 (§1.6, §1.10). */
export async function proyectoRadar(
  userId: number,
  o: {
    nombre?: string;
    id?: string;
    deps?: Dep[] | null;
    temas?: Tema[] | null;
    encendido?: boolean;
    pushHace?: number | null; // días; null = sin push
    creado?: Date;
  } = {},
): Promise<{ id: string; token: string }> {
  const p = await crearProyecto(userId, {
    ...(o.nombre ? { nombre: o.nombre } : {}),
    ...(o.id ? { id: o.id } : {}),
    ...(o.creado ? { creado: o.creado } : {}),
  });
  const push = o.pushHace === undefined ? 1 : o.pushHace;
  const recibido = push === null ? null : new Date(AHORA.getTime() - push * DIA_MS).toISOString();
  await DB.prepare(
    "UPDATE projects SET radar_enabled = ?1, radar_enabled_at = ?2, radar_deps = ?3, radar_topics = ?4, latest_received_at = ?5 WHERE id = ?6",
  )
    .bind(
      o.encendido === false ? 0 : 1,
      o.encendido === false ? null : AHORA.toISOString(),
      o.deps ? JSON.stringify(o.deps) : null,
      o.temas ? JSON.stringify(o.temas) : null,
      recibido,
      p.id,
    )
    .run();
  return p;
}

/** Snapshot S con dependencias y temas de radar (la propiedad `dependencies` es la propuesta de §1.1). */
export function snapshotConDeps(deps: Dep[] | null = [dep("left-pad", "1.3.0")], temas: Tema[] | null = null): any {
  const s = snapshotS();
  if (deps) s.dependencies = deps.map((d) => ({ dev: false, ...d }));
  if (temas) s.tracks[0].radar = temas;
  return s;
}

export const temas = (n: number, prefijo = "tema"): Tema[] => Array.from({ length: n }, (_, i) => ({ key: "Tecnologías", value: `${prefijo}-${String(i + 1).padStart(2, "0")}` }));

export async function usuarioYProyecto(githubId = 1, login = "demo"): Promise<{ userId: number }> {
  return { userId: await crearUsuario(githubId, login) };
}

export async function crearCorrida(
  kind: "cve" | "news",
  o: { status?: string; week?: string; startedAt?: Date; finishedAt?: Date | null } = {},
): Promise<number> {
  const r = await DB.prepare(
    "INSERT INTO radar_runs (kind, week, started_at, finished_at, status) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING id",
  )
    .bind(kind, o.week ?? SEMANA, (o.startedAt ?? AHORA).toISOString(), o.finishedAt ? o.finishedAt.toISOString() : null, o.status ?? "running")
    .first<{ id: number }>();
  return r!.id;
}

export async function presupuesto(week = SEMANA): Promise<{ cap_micros: number; spent_micros: number; reserved_micros: number } | null> {
  return DB.prepare("SELECT cap_micros, spent_micros, reserved_micros FROM radar_budget WHERE week = ?1").bind(week).first();
}

export async function fijarGasto(spent: number, week = SEMANA, cap = 2_000_000, reserved = 0): Promise<void> {
  await DB.prepare("INSERT OR REPLACE INTO radar_budget (week, cap_micros, spent_micros, reserved_micros) VALUES (?1, ?2, ?3, ?4)")
    .bind(week, cap, spent, reserved)
    .run();
}

export async function cuenta(tabla: string, donde = "1=1"): Promise<number> {
  return (await DB.prepare(`SELECT COUNT(*) AS n FROM ${tabla} WHERE ${donde}`).first<{ n: number }>())!.n;
}

export async function json<T = any>(res: Response): Promise<T> {
  return (await res.json()) as T;
}
