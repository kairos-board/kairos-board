// Acceso a D1 (diseño h1-api.md §2 y §6.1). Siempre con parámetros enlazados; nunca SQL concatenado.
// H1-2: toda sentencia que toca datos de un proyecto en una ruta con sesión lleva user_id.
import { MAX_PROJECTS_PER_USER, MAX_SESSIONS_PER_USER, PUSH_LIMIT, SESSION_TTL_SECONDS, HISTORY_DAYS } from "./limits.js";
import type { SnapshotV1 } from "./validate.js";

export interface SessionUser {
  id: number;
  github_id: number;
  login: string;
  avatar_url: string | null;
}

export interface ProjectRow {
  id: string;
  name: string;
  created_at: string;
  token_hint: string;
  token_created_at: string;
  latest_received_at: string | null;
  last_seen_at: string | null;
  latest_body: string | null;
  radar_enabled: number;
}

export interface DayRow {
  day: string;
  percent: number | null;
  weight_done: number;
  weight_total: number;
}

const PROJECT_COLUMNS = "id, name, created_at, token_hint, token_created_at, latest_received_at, last_seen_at, latest_body, radar_enabled";

const esUnique = (e: unknown) => e instanceof Error && /UNIQUE constraint failed/i.test(e.message) && /name_key/.test(e.message);

// --- Usuarios y sesiones ---

export async function upsertUser(
  db: D1Database,
  gh: { id: number; login: string; avatar_url: string | null },
  now: string,
): Promise<SessionUser> {
  const fila = await db
    .prepare(
      `INSERT INTO users (github_id, login, avatar_url, created_at, last_login_at) VALUES (?1, ?2, ?3, ?4, ?4)
       ON CONFLICT (github_id) DO UPDATE SET login = excluded.login, avatar_url = excluded.avatar_url, last_login_at = excluded.last_login_at
       RETURNING id, github_id, login, avatar_url`,
    )
    .bind(gh.id, gh.login, gh.avatar_url, now)
    .first<SessionUser>();
  if (!fila) throw new Error("upsertUser sin fila");
  return fila;
}

/**
 * Abre una sesión en un batch: borra las vencidas de todos, la sesión previa que llegó en la cookie (H1-10),
 * inserta la nueva y deja como máximo 10 por usuario (las más nuevas).
 */
export async function createSession(
  db: D1Database,
  userId: number,
  idHash: string,
  now: Date,
  previousHash: string | null = null,
): Promise<void> {
  const ahora = now.toISOString();
  const vence = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  const sentencias = [db.prepare("DELETE FROM sessions WHERE expires_at <= ?1").bind(ahora)];
  if (previousHash) sentencias.push(db.prepare("DELETE FROM sessions WHERE id_hash = ?1").bind(previousHash));
  sentencias.push(
    db.prepare("INSERT INTO sessions (id_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)").bind(idHash, userId, ahora, vence),
    db
      .prepare(
        `DELETE FROM sessions WHERE user_id = ?1 AND id_hash NOT IN (
           SELECT id_hash FROM sessions WHERE user_id = ?1 ORDER BY created_at DESC, id_hash DESC LIMIT ?2)`,
      )
      .bind(userId, MAX_SESSIONS_PER_USER),
  );
  await db.batch(sentencias);
}

export async function findSessionUser(db: D1Database, idHash: string, now: string): Promise<SessionUser | null> {
  return db
    .prepare(
      `SELECT u.id, u.github_id, u.login, u.avatar_url FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id_hash = ?1 AND s.expires_at > ?2`,
    )
    .bind(idHash, now)
    .first<SessionUser>();
}

export async function deleteSession(db: D1Database, idHash: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE id_hash = ?1").bind(idHash).run();
}

// --- Proyectos ---

export async function listProjects(db: D1Database, userId: number): Promise<ProjectRow[]> {
  const r = await db
    .prepare(`SELECT ${PROJECT_COLUMNS} FROM projects WHERE user_id = ?1 ORDER BY created_at, id`)
    .bind(userId)
    .all<ProjectRow>();
  return r.results;
}

/** Inserta si el usuario tiene menos de 20 proyectos (en la misma sentencia) y el nombre no está repetido. */
export async function insertProject(
  db: D1Database,
  p: { id: string; userId: number; name: string; key: string; tokenHash: string; hint: string; now: string },
): Promise<ProjectRow | "duplicate_name" | "project_limit"> {
  try {
    const fila = await db
      .prepare(
        `INSERT INTO projects (id, user_id, name, name_key, token_hash, token_hint, token_created_at, created_at, updated_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?7
         WHERE (SELECT COUNT(*) FROM projects WHERE user_id = ?2) < ?8
         RETURNING ${PROJECT_COLUMNS}`,
      )
      .bind(p.id, p.userId, p.name, p.key, p.tokenHash, p.hint, p.now, MAX_PROJECTS_PER_USER)
      .first<ProjectRow>();
    return fila ?? "project_limit";
  } catch (e) {
    if (esUnique(e)) return "duplicate_name";
    throw e;
  }
}

export async function renameProject(
  db: D1Database,
  userId: number,
  id: string,
  name: string,
  key: string,
  now: string,
): Promise<ProjectRow | "not_found" | "duplicate_name"> {
  try {
    const fila = await db
      .prepare(
        `UPDATE projects SET name = ?3, name_key = ?4, updated_at = ?5 WHERE id = ?1 AND user_id = ?2
         RETURNING ${PROJECT_COLUMNS}`,
      )
      .bind(id, userId, name, key, now)
      .first<ProjectRow>();
    return fila ?? "not_found";
  } catch (e) {
    if (esUnique(e)) return "duplicate_name";
    throw e;
  }
}

/** Borra el proyecto y su historial solo si es del usuario (H1-2). */
export async function deleteProject(db: D1Database, userId: number, id: string): Promise<boolean> {
  const [, , , proyectos] = await db.batch([
    db
      .prepare("DELETE FROM project_days WHERE project_id = ?1 AND EXISTS (SELECT 1 FROM projects WHERE id = ?1 AND user_id = ?2)")
      .bind(id, userId),
    db
      .prepare("DELETE FROM radar_run_projects WHERE project_id = ?1 AND EXISTS (SELECT 1 FROM projects WHERE id = ?1 AND user_id = ?2)")
      .bind(id, userId),
    db
      .prepare("DELETE FROM radar_topic_usage WHERE project_id = ?1 AND EXISTS (SELECT 1 FROM projects WHERE id = ?1 AND user_id = ?2)")
      .bind(id, userId),
    db.prepare("DELETE FROM projects WHERE id = ?1 AND user_id = ?2").bind(id, userId),
  ]);
  return (proyectos?.meta.changes ?? 0) > 0;
}

export async function rotateToken(
  db: D1Database,
  userId: number,
  id: string,
  tokenHash: string,
  hint: string,
  now: string,
): Promise<boolean> {
  const r = await db
    .prepare("UPDATE projects SET token_hash = ?3, token_hint = ?4, token_created_at = ?5, updated_at = ?5 WHERE id = ?1 AND user_id = ?2")
    .bind(id, userId, tokenHash, hint, now)
    .run();
  return r.meta.changes > 0;
}

export async function projectByTokenHash(db: D1Database, tokenHash: string): Promise<{ id: string; token_hash: string } | null> {
  return db.prepare("SELECT id, token_hash FROM projects WHERE token_hash = ?1").bind(tokenHash).first();
}

// --- Snapshots ---

/**
 * Cupo de envíos en una sola sentencia atómica (§4.7). La ventana se reinicia si venció o si empieza en el
 * futuro (reloj del servidor hacia atrás, decisión 8). `gone`: el proyecto ya no existe (R2 → 401).
 */
export async function takePushSlot(
  db: D1Database,
  projectId: string,
  now: Date,
): Promise<{ ok: true } | { ok: false; retryAfter: number } | { ok: false; gone: true }> {
  const ventanaMs = PUSH_LIMIT.windowSeconds * 1000;
  const ahora = now.toISOString();
  const limite = new Date(now.getTime() - ventanaMs).toISOString();
  const reinicia = "(rate_window_start IS NULL OR rate_window_start <= ?2 OR rate_window_start > ?1)";
  const fila = await db
    .prepare(
      `UPDATE projects SET
         rate_count = CASE WHEN ${reinicia} THEN 1 ELSE rate_count + 1 END,
         rate_window_start = CASE WHEN ${reinicia} THEN ?1 ELSE rate_window_start END
       WHERE id = ?3 AND (${reinicia} OR rate_count < ?4)
       RETURNING rate_count`,
    )
    .bind(ahora, limite, projectId, PUSH_LIMIT.max)
    .first<{ rate_count: number }>();
  if (fila) return { ok: true };
  const actual = await db.prepare("SELECT rate_window_start FROM projects WHERE id = ?1").bind(projectId).first<{ rate_window_start: string | null }>();
  if (!actual) return { ok: false, gone: true };
  const inicio = actual.rate_window_start ? Date.parse(actual.rate_window_start) : now.getTime();
  const segundos = Math.ceil((inicio + ventanaMs - now.getTime()) / 1000);
  const retryAfter = Math.min(PUSH_LIMIT.windowSeconds, Math.max(1, Number.isFinite(segundos) ? segundos : PUSH_LIMIT.windowSeconds));
  return { ok: false, retryAfter };
}

/**
 * Guarda el snapshot y el % del día en un batch (transacción). §4.6.
 * `recordDay` false (R3, relojes desfasados): se guarda como último, sin tocar project_days.
 * "gone": el proyecto se borró durante el envío (auditoría QA → 401); el batch no escribe nada.
 *
 * Radar (h2-diseno.md §1.6, A3): quien llama prepara las dos variantes (con y sin `dependencies`) y el UPDATE elige
 * una según `radar_enabled` EN LA MISMA SENTENCIA, así un PATCH concurrente no deja dependencias guardadas.
 * Devuelve además el valor de `radar_enabled` que se aplicó.
 */
export async function recordSnapshot(
  db: D1Database,
  a: {
    projectId: string;
    now: string;
    recordDay: boolean;
    snapshot: SnapshotV1;
    /** Variante con radar encendido: cuerpo tal cual y su hash. */
    con: { body: string; hash: string; deps: string | null; topics: string };
    /** Variante con radar apagado: sin dependencies. */
    sin: { body: string; hash: string };
  },
): Promise<{ status: "created" | "unchanged" | "gone"; radar: boolean }> {
  const p = a.snapshot.project;
  const on = "radar_enabled = 1";
  const sentencias = [
    db
      .prepare(
        `UPDATE projects SET
           latest_body = CASE WHEN ${on} THEN ?2 ELSE ?7 END, latest_hash = CASE WHEN ${on} THEN ?3 ELSE ?8 END,
           latest_received_at = ?4, last_seen_at = ?4, updated_at = ?4,
           radar_deps = CASE WHEN ${on} THEN ?5 END, radar_topics = CASE WHEN ${on} THEN ?6 END
         WHERE id = ?1 AND (latest_hash IS NULL OR latest_hash <> CASE WHEN ${on} THEN ?3 ELSE ?8 END)
         RETURNING radar_enabled`,
      )
      .bind(a.projectId, a.con.body, a.con.hash, a.now, a.con.deps, a.con.topics, a.sin.body, a.sin.hash),
    db
      .prepare(
        `UPDATE projects SET last_seen_at = ?2 WHERE id = ?1 AND latest_hash = CASE WHEN ${on} THEN ?3 ELSE ?4 END
         RETURNING radar_enabled`,
      )
      .bind(a.projectId, a.now, a.con.hash, a.sin.hash),
  ];
  if (a.recordDay) {
    sentencias.push(
      db
        .prepare(
          `INSERT INTO project_days (project_id, day, percent, weight_done, weight_total, received_at)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE EXISTS (SELECT 1 FROM projects WHERE id = ?1)
           ON CONFLICT (project_id, day) DO UPDATE SET percent = excluded.percent, weight_done = excluded.weight_done,
             weight_total = excluded.weight_total, received_at = excluded.received_at`,
        )
        .bind(a.projectId, a.snapshot.today, p.percent, p.weight_done, p.weight_total, a.now),
    );
  }
  const [cambio, visto] = await db.batch<{ radar_enabled: number }>(sentencias);
  const creado = cambio?.results[0];
  if (creado) return { status: "created", radar: creado.radar_enabled === 1 };
  const igual = visto?.results[0];
  return igual ? { status: "unchanged", radar: igual.radar_enabled === 1 } : { status: "gone", radar: false };
}

/** Últimos 400 días en orden ascendente; null si el proyecto no existe o es de otro usuario. */
export async function listDays(db: D1Database, userId: number, projectId: string): Promise<DayRow[] | null> {
  const [dueno, dias] = await db.batch<Record<string, unknown>>([
    db.prepare("SELECT 1 AS ok FROM projects WHERE id = ?1 AND user_id = ?2").bind(projectId, userId),
    db
      .prepare(
        `SELECT day, percent, weight_done, weight_total FROM (
           SELECT d.day, d.percent, d.weight_done, d.weight_total FROM project_days d
           JOIN projects p ON p.id = d.project_id
           WHERE d.project_id = ?1 AND p.user_id = ?2 ORDER BY d.day DESC LIMIT ?3
         ) ORDER BY day ASC`,
      )
      .bind(projectId, userId, HISTORY_DAYS),
  ]);
  if (!dueno || dueno.results.length === 0) return null;
  return (dias?.results ?? []) as unknown as DayRow[];
}

// --- Radar (h2-diseno.md §1.6 y §2.1) ---

/** `true`/`false` según el interruptor del radar; null si el proyecto ya no existe. */
export async function radarEnabled(db: D1Database, projectId: string): Promise<boolean | null> {
  const f = await db.prepare("SELECT radar_enabled FROM projects WHERE id = ?1").bind(projectId).first<{ radar_enabled: number }>();
  return f ? f.radar_enabled === 1 : null;
}

export async function findOwnProject(db: D1Database, userId: number, id: string): Promise<(ProjectRow & { latest_hash: string | null }) | null> {
  return db
    .prepare(`SELECT ${PROJECT_COLUMNS}, latest_hash FROM projects WHERE id = ?1 AND user_id = ?2`)
    .bind(id, userId)
    .first();
}

/**
 * Enciende o apaga el radar.
 * Encender: `radar_topics` se deriva de `latest_body` en SQL (un push `unchanged` no los actualiza).
 * Apagar (A3): borra los datos derivados y sus filas de corridas y quita `dependencies` de `latest_body`. Si el hash
 * leído antes (`viejo`) sigue vigente se usa la reescritura exacta calculada por quien llama; si un push llegó en medio,
 * se quita en SQL con json_remove y el hash se anula (el próximo push idéntico se guardará de nuevo).
 */
export async function setRadar(
  db: D1Database,
  userId: number,
  id: string,
  on: boolean,
  now: string,
  viejo: { hash: string | null; reescrito: { body: string; hash: string } | null },
): Promise<ProjectRow | null> {
  const sentencias: D1PreparedStatement[] = [];
  if (on) {
    sentencias.push(
      db
        .prepare(
          `UPDATE projects SET radar_enabled = 1, radar_enabled_at = ?3, updated_at = ?3,
             radar_topics = CASE WHEN latest_body IS NULL THEN NULL ELSE (
               SELECT json_group_array(json_object('key', json_extract(r.value, '$.key'), 'value', json_extract(r.value, '$.value')))
               FROM json_each(latest_body, '$.tracks') t, json_each(t.value, '$.radar') r) END
           WHERE id = ?1 AND user_id = ?2 AND radar_enabled = 0`,
        )
        .bind(id, userId, now),
    );
  } else {
    sentencias.push(
      db
        .prepare(
          `UPDATE projects SET radar_enabled = 0, radar_enabled_at = NULL, radar_deps = NULL, radar_topics = NULL, updated_at = ?3,
             latest_body = CASE WHEN latest_hash IS ?5 THEN COALESCE(?4, latest_body) ELSE json_remove(latest_body, '$.dependencies') END,
             latest_hash = CASE WHEN latest_hash IS ?5 THEN COALESCE(?6, latest_hash) ELSE NULL END
           WHERE id = ?1 AND user_id = ?2`,
        )
        .bind(id, userId, now, viejo.reescrito?.body ?? null, viejo.hash, viejo.reescrito?.hash ?? null),
      db
        .prepare("DELETE FROM radar_run_projects WHERE project_id = ?1 AND EXISTS (SELECT 1 FROM projects WHERE id = ?1 AND user_id = ?2)")
        .bind(id, userId),
    );
  }
  await db.batch(sentencias);
  return db.prepare(`SELECT ${PROJECT_COLUMNS} FROM projects WHERE id = ?1 AND user_id = ?2`).bind(id, userId).first<ProjectRow>();
}
