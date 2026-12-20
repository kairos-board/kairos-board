// Board, proyectos e historial (diseño h1-api.md §4.3 y §4.4; H1-2 y H1-4).
import { checkOrigin, requireSession, type SessionUser } from "../auth.js";
import { renderBoard, renderProject } from "../board.js";
import { contentHash, sha256Hex } from "../crypto.js";
import { deleteProject, findOwnProject, insertProject, listDays, listProjects, renameProject, rotateToken, setRadar } from "../db.js";
import { errorResponse, json, jsonText, notFound } from "../errors.js";
import { PROJECT_ID_RE, newProjectId, newProjectToken, tokenHint } from "../ids.js";
import { normalizeProjectName } from "../names.js";
import { hasExactKeys, readJsonBody, type Ctx } from "../router.js";

const INVALID_NAME = "El nombre debe tener de 1 a 100 caracteres, sin caracteres de control.";
const INVALID_BODY = "El cuerpo solo admite «name» (texto) y «radar» (true o false).";

/** Mutación con sesión: Origin primero (CSRF), luego la sesión. */
async function mutationUser(ctx: Ctx): Promise<{ ok: true; user: SessionUser } | { ok: false; res: Response }> {
  const origen = checkOrigin(ctx.req, ctx.env);
  if (origen) return { ok: false, res: origen };
  return requireSession(ctx.req, ctx.env, ctx.deps);
}

/** Lee `{"name"?: string, "radar"?: boolean}` con al menos una clave (h2-diseno.md §2.1). */
async function readPatch(ctx: Ctx): Promise<{ ok: true; name?: { name: string; key: string }; radar?: boolean } | { ok: false; res: Response }> {
  const cuerpo = await readJsonBody(ctx);
  if (!cuerpo.ok) return cuerpo;
  const v = cuerpo.value;
  const malo = { ok: false as const, res: errorResponse(422, "invalid_body", INVALID_BODY) };
  if (typeof v !== "object" || v === null || Array.isArray(v)) return malo;
  const o = v as Record<string, unknown>;
  const claves = Object.keys(o);
  if (claves.length === 0 || !claves.every((k) => k === "name" || k === "radar")) return malo;
  if (("name" in o && typeof o["name"] !== "string") || ("radar" in o && typeof o["radar"] !== "boolean")) return malo;
  const out: { ok: true; name?: { name: string; key: string }; radar?: boolean } = { ok: true };
  if (typeof o["name"] === "string") {
    const n = normalizeProjectName(o["name"]);
    if (!n.ok) return { ok: false, res: errorResponse(422, "invalid_name", INVALID_NAME) };
    out.name = { name: n.name, key: n.key };
  }
  if (typeof o["radar"] === "boolean") out.radar = o["radar"];
  return out;
}

/** Lee `{"name": "…"}` y lo normaliza (alta de proyecto). */
async function readName(ctx: Ctx): Promise<{ ok: true; name: string; key: string } | { ok: false; res: Response }> {
  const cuerpo = await readJsonBody(ctx);
  if (!cuerpo.ok) return cuerpo;
  const v = cuerpo.value;
  if (!hasExactKeys(v, ["name"]) || typeof v["name"] !== "string") {
    return { ok: false, res: errorResponse(422, "invalid_body", "El cuerpo solo admite «name» (texto).") };
  }
  const n = normalizeProjectName(v["name"]);
  if (!n.ok) return { ok: false, res: errorResponse(422, "invalid_name", INVALID_NAME) };
  return n;
}

const duplicado = (name: string) => errorResponse(409, "duplicate_name", `Ya tienes un proyecto llamado «${name}».`);

export async function board(ctx: Ctx): Promise<Response> {
  const s = await requireSession(ctx.req, ctx.env, ctx.deps);
  if (!s.ok) return s.res;
  const proyectos = await listProjects(ctx.env.DB, s.user.id);
  return jsonText(200, renderBoard(s.user, proyectos, ctx.deps.now().toISOString()));
}

export async function createProject(ctx: Ctx): Promise<Response> {
  const s = await mutationUser(ctx);
  if (!s.ok) return s.res;
  const n = await readName(ctx);
  if (!n.ok) return n.res;
  const { env, deps } = ctx;
  const token = newProjectToken(deps);
  const r = await insertProject(env.DB, {
    id: newProjectId(deps),
    userId: s.user.id,
    name: n.name,
    key: n.key,
    tokenHash: await sha256Hex(token),
    hint: tokenHint(token),
    now: deps.now().toISOString(),
  });
  if (r === "duplicate_name") return duplicado(n.name);
  if (r === "project_limit") return errorResponse(409, "project_limit", "Llegaste al máximo de 20 proyectos.");
  // El token se muestra solo aquí; nunca se registra.
  const setup = JSON.stringify({ server: `${env.APP_ORIGIN}/api`, project_id: r.id });
  return jsonText(201, `{"project":${renderProject(r)},"token":${JSON.stringify(token)},"setup":${setup}}`);
}

export async function patchProject(ctx: Ctx, [id]: string[]): Promise<Response> {
  const s = await mutationUser(ctx);
  if (!s.ok) return s.res;
  if (!id || !PROJECT_ID_RE.test(id)) return notFound();
  const p = await readPatch(ctx);
  if (!p.ok) return p.res;
  const { env, deps } = ctx;
  const ahora = deps.now().toISOString();
  let fila = await findOwnProject(env.DB, s.user.id, id);
  if (!fila) return notFound();
  if (p.name) {
    const r = await renameProject(env.DB, s.user.id, id, p.name.name, p.name.key, ahora);
    if (r === "not_found") return notFound();
    if (r === "duplicate_name") return duplicado(p.name.name);
    fila = { ...r, latest_hash: fila.latest_hash };
  }
  if (p.radar !== undefined && p.radar !== (fila.radar_enabled === 1)) {
    const actualizada = await setRadar(env.DB, s.user.id, id, p.radar, ahora, { hash: fila.latest_hash, reescrito: p.radar ? null : await sinDependencias(fila.latest_body) });
    if (!actualizada) return notFound();
    fila = { ...actualizada, latest_hash: null };
  }
  return jsonText(200, `{"project":${renderProject(fila)}}`);
}

/** A3: `latest_body` sin `dependencies` y su hash nuevo; null si no tenía (no hace falta reescribir). */
async function sinDependencias(body: string | null): Promise<{ body: string; hash: string } | null> {
  if (body === null) return null;
  let obj: unknown;
  try {
    obj = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof obj !== "object" || obj === null || Array.isArray(obj) || !("dependencies" in obj)) return null;
  const copia = obj as Record<string, unknown>;
  delete copia["dependencies"];
  return { body: JSON.stringify(copia), hash: await contentHash(copia) };
}

export async function removeProject(ctx: Ctx, [id]: string[]): Promise<Response> {
  const s = await mutationUser(ctx);
  if (!s.ok) return s.res;
  if (!id || !PROJECT_ID_RE.test(id)) return notFound();
  if (!(await deleteProject(ctx.env.DB, s.user.id, id))) return notFound();
  return new Response(null, { status: 204 });
}

export async function rotateProjectToken(ctx: Ctx, [id]: string[]): Promise<Response> {
  const s = await mutationUser(ctx);
  if (!s.ok) return s.res;
  if (!id || !PROJECT_ID_RE.test(id)) return notFound();
  const token = newProjectToken(ctx.deps);
  const hint = tokenHint(token);
  const ahora = ctx.deps.now().toISOString();
  if (!(await rotateToken(ctx.env.DB, s.user.id, id, await sha256Hex(token), hint, ahora))) return notFound();
  return json(200, { token, token_hint: hint, token_created_at: ahora });
}

export async function projectHistory(ctx: Ctx, [id]: string[]): Promise<Response> {
  const s = await requireSession(ctx.req, ctx.env, ctx.deps);
  if (!s.ok) return s.res;
  if (!id || !PROJECT_ID_RE.test(id)) return notFound();
  const dias = await listDays(ctx.env.DB, s.user.id, id);
  if (!dias) return notFound();
  return json(200, {
    project_id: id,
    days: dias.map((d) => ({ day: d.day, percent: d.percent, weight_done: d.weight_done, weight_total: d.weight_total })),
  });
}
