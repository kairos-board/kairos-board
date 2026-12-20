// Corridas del radar en D1: abandono, purga y cierre (diseño h2-diseno.md §1.9, §1.10 y §2.3).
import { settleOpenStatements } from "./presupuesto.js";
import { isoWeek } from "./puro.js";

export const ABANDON_AFTER_MS = 2 * 3_600_000;
export const PURGE_AFTER_MS = 56 * 86_400_000; // 8 semanas
export const ACTIVE_WINDOW_MS = 28 * 86_400_000;

export interface RunRow {
  id: number;
  kind: "cve" | "news";
  week: string;
  status: string;
}

export async function findRun(db: D1Database, id: number): Promise<RunRow | null> {
  return db.prepare("SELECT id, kind, week, status FROM radar_runs WHERE id = ?1").bind(id).first<RunRow>();
}

/** Marca `abandoned` las corridas `running` de ese tipo con más de 2 h y cobra completas sus reservas abiertas. */
export async function abandonStale(db: D1Database, kind: "cve" | "news", now: Date): Promise<void> {
  const limite = new Date(now.getTime() - ABANDON_AFTER_MS).toISOString();
  const ahora = now.toISOString();
  const filtro = "kind = ?1 AND status = 'running' AND started_at < ?2";
  await db.batch([
    ...settleOpenStatements(db, filtro, [kind, limite], ahora),
    db.prepare(`UPDATE radar_runs SET status = 'abandoned', finished_at = ?3 WHERE ${filtro}`).bind(kind, limite, ahora),
  ]);
}

/** Purga a las 8 semanas (B2, B3): corridas (en cascada), vulnerabilidades sin hits, usos de temas y reservas liquidadas. */
export async function purge(db: D1Database, now: Date): Promise<void> {
  const limite = new Date(now.getTime() - PURGE_AFTER_MS);
  await db.batch([
    db.prepare("DELETE FROM radar_runs WHERE started_at < ?1").bind(limite.toISOString()),
    db.prepare("DELETE FROM radar_reservations WHERE settled_at IS NOT NULL AND settled_at < ?1").bind(limite.toISOString()),
    db.prepare("DELETE FROM radar_topic_usage WHERE week < ?1").bind(isoWeek(limite)),
    db.prepare("DELETE FROM osv_vulns WHERE NOT EXISTS (SELECT 1 FROM radar_cve_hits h WHERE h.vuln_id = osv_vulns.id)"),
  ]);
}

/** Cierra una corrida abierta y cobra completas sus reservas pendientes. Devuelve false si ya estaba cerrada. */
export async function finishRun(
  db: D1Database,
  runId: number,
  f: { status: string; osvQueries: number | null; error: string | null },
  now: string,
): Promise<boolean> {
  const res = await db.batch([
    ...settleOpenStatements(db, "id = ?1 AND status = 'running'", [runId], now),
    db
      .prepare(
        `UPDATE radar_runs SET status = ?2, finished_at = ?3, osv_queries = COALESCE(?4, osv_queries),
           error = COALESCE(?5, error), stopped_by_cap = ?6
         WHERE id = ?1 AND status = 'running'`,
      )
      .bind(runId, f.status, now, f.osvQueries, f.error, f.status === "stopped_budget" ? 1 : 0),
  ]);
  return (res[2]?.meta.changes ?? 0) > 0;
}
