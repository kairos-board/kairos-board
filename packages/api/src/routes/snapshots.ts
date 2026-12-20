// POST /api/v1/snapshots (diseño h1-api.md §4.5–§4.7). Las comprobaciones van en el orden del diseño.
import { requireProjectToken, unauthorized } from "../auth.js";
import { isJsonContentType, readLimitedText } from "../body.js";
import { contentHash } from "../crypto.js";
import { recordSnapshot, takePushSlot } from "../db.js";
import { errorResponse, json } from "../errors.js";
import { HISTORY_DAY_MARGIN, MAX_SNAPSHOT_BYTES } from "../limits.js";
import type { Ctx } from "../router.js";
import { validateSnapshot } from "../validate.js";

const DEMASIADO_GRANDE = "El snapshot pesa más de 128 KiB; usa detail «summary».";

const DIA_MS = 86_400_000;

/** R3: |días de calendario entre `today` (AAAA-MM-DD) y la fecha UTC de `now`| ≤ 2. */
export function withinHistoryMargin(today: string, now: Date): boolean {
  const dia = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(dia)) return false;
  const hoyUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.abs(Math.round((dia - hoyUtc) / DIA_MS)) <= HISTORY_DAY_MARGIN;
}

export async function postSnapshot(ctx: Ctx): Promise<Response> {
  const { req, env, deps } = ctx;

  // 2. Content-Type
  if (!isJsonContentType(req.headers.get("Content-Type"))) {
    return errorResponse(415, "unsupported_media_type", "Envía el snapshot con Content-Type: application/json.");
  }
  // 3. Content-Encoding
  const codificacion = req.headers.get("Content-Encoding");
  if (codificacion !== null && codificacion.trim().toLowerCase() !== "identity") {
    return errorResponse(415, "unsupported_encoding", "No se acepta Content-Encoding; envía el JSON sin comprimir.");
  }
  // 4. Content-Length declarado
  const largo = req.headers.get("Content-Length");
  if (largo !== null && /^\d+$/.test(largo.trim()) && Number(largo.trim()) > MAX_SNAPSHOT_BYTES) {
    return errorResponse(413, "payload_too_large", DEMASIADO_GRANDE);
  }
  // 5. Bearer
  const t = await requireProjectToken(req, env);
  if (!t.ok) return t.res;
  // 5b. Kairos-Project
  const declarado = req.headers.get("Kairos-Project");
  if (declarado !== null && declarado !== t.projectId) {
    return errorResponse(403, "project_mismatch", "El token es de otro proyecto.");
  }
  // 6. Cupo
  const now = deps.now();
  const cupo = await takePushSlot(env.DB, t.projectId, now);
  if ("gone" in cupo) return unauthorized();
  if (!cupo.ok) {
    return errorResponse(429, "rate_limited", `Demasiados envíos para este proyecto; vuelve a intentar en ${Math.ceil(cupo.retryAfter / 60)} min.`, {
      headers: { "Retry-After": String(cupo.retryAfter) },
    });
  }
  // 7–8. Cuerpo con tope y UTF-8 estricto
  const leido = await readLimitedText(req, MAX_SNAPSHOT_BYTES);
  if (!leido.ok) {
    return leido.reason === "too_large"
      ? errorResponse(413, "payload_too_large", DEMASIADO_GRANDE)
      : errorResponse(400, "invalid_encoding", "El cuerpo no es UTF-8 válido.");
  }
  // 9. JSON
  let valor: unknown;
  try {
    valor = JSON.parse(leido.text);
  } catch {
    return errorResponse(400, "invalid_json", "El cuerpo no es JSON válido.");
  }
  // 10–11. Schema
  const v = validateSnapshot(valor);
  if (!v.ok) {
    return v.code === "unsupported_schema"
      ? errorResponse(422, "unsupported_schema", v.message)
      : errorResponse(422, "invalid_snapshot", v.message, { details: v.details });
  }
  // 12. Guardar el texto tal cual se recibió. Excepción (h2-diseno.md §1.6, A3): con el radar apagado se quitan
  // las dependencias del objeto ya parseado y se guarda ese objeto; el hash se calcula después de quitarlas.
  // Las dos variantes se calculan aquí y la sentencia SQL elige según `radar_enabled` (sin carrera con el PATCH).
  const snapshot = v.snapshot;
  const traeDeps = "dependencies" in snapshot;
  const hashCon = await contentHash(snapshot);
  const depsJson = traeDeps ? JSON.stringify(snapshot["dependencies"]) : null;
  let sin = { body: leido.text, hash: hashCon };
  if (traeDeps) {
    const copia = { ...snapshot };
    delete copia["dependencies"];
    sin = { body: JSON.stringify(copia), hash: await contentHash(copia) };
  }
  const ahora = now.toISOString();
  const r = await recordSnapshot(env.DB, {
    projectId: t.projectId,
    now: ahora,
    recordDay: withinHistoryMargin(snapshot.today, now),
    snapshot,
    con: { body: leido.text, hash: hashCon, deps: depsJson, topics: JSON.stringify(temasDelRadar(snapshot)) },
    sin,
  });
  if (r.status === "gone") return unauthorized();
  return json(r.status === "created" ? 201 : 200, {
    status: r.status,
    project_id: t.projectId,
    received_at: ahora,
    ...(traeDeps ? { dependencies_stored: r.radar } : {}),
  });
}

/** Todos los temas de radar de las pistas, en orden, como {key, value} (h2-diseno.md §1.6). */
function temasDelRadar(snapshot: Record<string, unknown>): { key: string; value: string }[] {
  const pistas = Array.isArray(snapshot["tracks"]) ? (snapshot["tracks"] as { radar?: { key: string; value: string }[] }[]) : [];
  return pistas.flatMap((p) => (Array.isArray(p.radar) ? p.radar.map((t) => ({ key: t.key, value: t.value })) : []));
}
