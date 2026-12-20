// Reservas y cobros del presupuesto semanal (diseño h2-diseno.md §2.3, M4). Cada operación es un solo `db.batch`.

/** Reserva `amount` micro-USD si cabe en el tope de la semana; devuelve el id de la reserva o null (sin cambios). */
export async function reserve(db: D1Database, runId: number, week: string, amount: number, now: string = new Date().toISOString()): Promise<number | null> {
  const [tope, reserva] = await db.batch([
    db
      .prepare(
        `UPDATE radar_budget SET reserved_micros = reserved_micros + ?1
         WHERE week = ?2 AND spent_micros + reserved_micros + ?1 <= cap_micros`,
      )
      .bind(amount, week),
    db
      .prepare("INSERT INTO radar_reservations (run_id, week, amount, created_at) SELECT ?3, ?2, ?1, ?4 WHERE changes() = 1")
      .bind(amount, week, runId, now),
  ]);
  if ((tope?.meta.changes ?? 0) === 0 || (reserva?.meta.changes ?? 0) === 0) return null;
  return reserva!.meta.last_row_id;
}

export interface Uso {
  input_tokens: number;
  output_tokens: number;
  web_searches: number;
}

/**
 * Liquida una reserva con el costo real. Solo la primera liquidación cambia el presupuesto: las tres sentencias dependen
 * de que la reserva siga abierta y se evalúan antes de cerrarla, dentro de la misma transacción.
 */
export async function settle(
  db: D1Database,
  runId: number,
  reservationId: number,
  actual: number,
  uso: Uso = { input_tokens: 0, output_tokens: 0, web_searches: 0 },
  now: string = new Date().toISOString(),
): Promise<"ok" | "settled" | "not_found"> {
  const abierta = "SELECT 1 FROM radar_reservations WHERE id = ?1 AND run_id = ?2 AND settled_at IS NULL";
  const [, , cierre] = await db.batch([
    db
      .prepare(
        `UPDATE radar_budget SET spent_micros = spent_micros + ?3,
           reserved_micros = reserved_micros - (SELECT amount FROM radar_reservations WHERE id = ?1)
         WHERE week = (SELECT week FROM radar_reservations WHERE id = ?1 AND run_id = ?2 AND settled_at IS NULL)`,
      )
      .bind(reservationId, runId, actual),
    db
      .prepare(
        `UPDATE radar_runs SET input_tokens = input_tokens + ?3, output_tokens = output_tokens + ?4,
           web_searches = web_searches + ?5, cost_usd_micros = cost_usd_micros + ?6,
           error = CASE WHEN error IS NULL AND ?6 > (SELECT amount FROM radar_reservations WHERE id = ?1)
                        THEN 'Un cobro superó su reserva.' ELSE error END
         WHERE id = ?2 AND EXISTS (${abierta})`,
      )
      .bind(reservationId, runId, uso.input_tokens, uso.output_tokens, uso.web_searches, actual),
    db.prepare("UPDATE radar_reservations SET settled_at = ?3 WHERE id = ?1 AND run_id = ?2 AND settled_at IS NULL").bind(reservationId, runId, now),
  ]);
  if ((cierre?.meta.changes ?? 0) > 0) return "ok";
  const existe = await db.prepare("SELECT 1 AS ok FROM radar_reservations WHERE id = ?1 AND run_id = ?2").bind(reservationId, runId).first();
  return existe ? "settled" : "not_found";
}

/** Sentencias que cobran COMPLETAS las reservas abiertas de las corridas que cumplan `filtroRuns` (B28, finish). */
export function settleOpenStatements(db: D1Database, filtroRuns: string, params: unknown[], now: string): D1PreparedStatement[] {
  const n = params.length;
  const enRuns = `run_id IN (SELECT id FROM radar_runs WHERE ${filtroRuns})`;
  const abiertas = (alias: string) => `SELECT COALESCE(SUM(amount), 0) FROM radar_reservations WHERE settled_at IS NULL AND ${enRuns} AND week = ${alias}.week`;
  return [
    db
      .prepare(`UPDATE radar_budget SET spent_micros = spent_micros + (${abiertas("radar_budget")}), reserved_micros = reserved_micros - (${abiertas("radar_budget")}) WHERE week IN (SELECT week FROM radar_reservations WHERE settled_at IS NULL AND ${enRuns})`)
      .bind(...params),
    db.prepare(`UPDATE radar_reservations SET settled_at = ?${n + 1} WHERE settled_at IS NULL AND ${enRuns}`).bind(...params, now),
  ];
}
