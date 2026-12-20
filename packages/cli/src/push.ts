// kairos push (diseño h1-api.md §5.5; cli-h0-seguridad.md §2; h1-api-seguridad.md H1-12).
// El cuerpo es exactamente la cadena de `status --dry-run` (C8). El token solo va en la cabecera Authorization.
import { lstat, stat } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import type { Command } from "./args.js";
import { consola, consolaCapturada, sinAvisos, type Consola } from "./consola.js";
import { CredentialsError, credentialsPath, readCredentials } from "./credentials.js";
import { depsH1, type Deps, type DepsH1 } from "./deps.js";
import { findRoot, isInside } from "./io.js";
import { RADAR_APAGADO } from "./lockfiles/index.js";
import { renderSnapshotJson } from "./render.js";
import { DEFAULT_SERVER, MAX_SNAPSHOT_BYTES, serverOrigin } from "./server.js";
import { errorDeLimites, leerConfig, prepareSnapshot } from "./snapshot-body.js";
import { codePointLength, sanitize } from "./text.js";
import { resolveToken } from "./token.js";
import { CLI_VERSION } from "./version.js";

/** H1-12: lo máximo que se lee de una respuesta antes de JSON.parse. */
export const MAX_RESPONSE_BYTES = 64 * 1024;
const MAX_SERVER_TEXT = 300;
const MAX_DETAILS = 10;

export type PushOutcome =
  | { kind: "created" | "unchanged" | "sent"; dependenciesStored?: boolean }
  | { kind: "http"; status: number; code?: string; message?: string; details?: { path: string; message: string }[]; retryAfter?: number }
  | { kind: "redirect" }
  | { kind: "timeout" }
  /** Decisión 5: llegaron cabeceras 2xx, pero el cuerpo no terminó a tiempo. */
  | { kind: "accepted-timeout" }
  | { kind: "network"; cause: string };

// --- Respuesta: lectura con tope y forma ---

/**
 * Lee como máximo `max` bytes del cuerpo; si hay más, cancela el resto y devuelve null (no se parsea). Si `signal`
 * se aborta durante la lectura, cancela el cuerpo y lanza el motivo del aborto: el tiempo máximo cubre el cuerpo.
 */
async function leerConTope(res: Response, max: number, signal: AbortSignal): Promise<string | null> {
  if (res.body === null) return "";
  signal.throwIfAborted();
  const reader = res.body.getReader();
  const alAbortar = () => {
    reader.cancel(signal.reason).catch(() => {});
  };
  signal.addEventListener("abort", alAbortar, { once: true });
  const trozos: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        await reader.cancel().catch(() => {});
        return null;
      }
      trozos.push(value);
    }
  } finally {
    signal.removeEventListener("abort", alAbortar);
    reader.releaseLock();
  }
  return new TextDecoder("utf-8").decode(Buffer.concat(trozos));
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function jsonOnull(texto: string | null): unknown {
  if (texto === null) return null;
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    return null;
  }
}

/** Texto del servidor: saneado y recortado a 300 puntos de código, sin puntos suspensivos (decisión 8). */
function textoServidor(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const recortado = codePointLength(v) > MAX_SERVER_TEXT ? [...v].slice(0, MAX_SERVER_TEXT).join("") : v;
  return sanitize(recortado);
}

function segundos(cabecera: string | null): number | undefined {
  if (cabecera === null || !/^\d{1,9}$/.test(cabecera.trim())) return undefined;
  return Number(cabecera.trim());
}

function errorDeHttp(status: number, cuerpo: unknown, retryAfter: string | null): PushOutcome {
  const o: Extract<PushOutcome, { kind: "http" }> = { kind: "http", status };
  const ra = segundos(retryAfter);
  if (ra !== undefined) o.retryAfter = ra;
  const error = esObjeto(cuerpo) ? cuerpo["error"] : undefined;
  if (esObjeto(error)) {
    if (typeof error["code"] === "string") o.code = error["code"];
    const message = textoServidor(error["message"]);
    if (message !== undefined) o.message = message;
    if (Array.isArray(error["details"])) {
      const details: { path: string; message: string }[] = [];
      for (const d of error["details"] as unknown[]) {
        if (details.length >= MAX_DETAILS) break;
        if (!esObjeto(d)) continue;
        details.push({ path: textoServidor(d["path"]) ?? "", message: textoServidor(d["message"]) ?? "" });
      }
      o.details = details;
    }
  }
  return o;
}

/** Nombre del error de un fetch rechazado, sin tocar su mensaje (que no se imprime). */
function nombre(e: unknown): string {
  return typeof e === "object" && e !== null && "name" in e && typeof e.name === "string" ? e.name : "";
}

function causa(e: unknown): unknown {
  return typeof e === "object" && e !== null && "cause" in e ? e.cause : undefined;
}

function codigoDeRed(e: unknown): string {
  for (let actual: unknown = e, i = 0; actual !== undefined && i < 4; actual = causa(actual), i++) {
    if (typeof actual === "object" && actual !== null && "code" in actual && typeof actual.code === "string" && /^[A-Z0-9_]{2,40}$/.test(actual.code)) {
      return actual.code;
    }
  }
  return "sin red";
}

/** Decisión 6: los códigos internos de undici no le dicen nada al usuario. */
function causaVisible(codigo: string): string {
  return codigo.startsWith("UND_ERR_") ? "conexión cerrada por el servidor" : codigo;
}

/** Tiempo agotado: el aborto propio, o un `UND_ERR_*_TIMEOUT` de undici (aclaración 8). */
function esTiempoAgotado(e: unknown, vencido: boolean): boolean {
  const n = nombre(e);
  if (vencido || n === "TimeoutError" || n === "AbortError") return true;
  return /^UND_ERR_[A-Z_]*TIMEOUT$/.test(codigoDeRed(e));
}

function esRedireccion(e: unknown): boolean {
  const c = causa(e);
  const texto = c instanceof Error ? c.message : typeof c === "string" ? c : "";
  return e instanceof TypeError && /redirect/i.test(texto);
}

/**
 * Envía el cuerpo tal cual, sin seguir redirecciones y con tiempo máximo. El plazo cubre la conexión, las cabeceras
 * y la lectura del cuerpo de la respuesta (auditoría H1). Nunca lanza.
 */
export async function sendSnapshot(a: {
  url: string;
  token: string;
  projectId: string;
  body: string;
  timeoutMs: number;
  fetch: typeof fetch;
}): Promise<PushOutcome> {
  const control = new AbortController();
  let vencido = false;
  const reloj = setTimeout(() => {
    vencido = true;
    control.abort(new DOMException("Tiempo agotado", "TimeoutError"));
  }, a.timeoutMs);
  const plazo = new Promise<never>((_ok, fallar) => {
    control.signal.addEventListener("abort", () => fallar(control.signal.reason), { once: true });
  });
  plazo.catch(() => {});
  let status: number | undefined;
  let retryAfter: string | null = null;
  try {
    const res = await Promise.race([
      a.fetch(a.url, {
        method: "POST",
        body: a.body,
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${a.token}`,
          "Kairos-Project": a.projectId,
          "User-Agent": `kairos-board/${CLI_VERSION}`,
        },
        signal: control.signal,
      }),
      plazo,
    ]);
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel().catch(() => {});
      return { kind: "redirect" };
    }
    status = res.status;
    retryAfter = res.headers.get("retry-after");
    const cuerpo = jsonOnull(await Promise.race([leerConTope(res, MAX_RESPONSE_BYTES, control.signal), plazo]));
    if (res.status >= 200 && res.status < 300) {
      if (!esObjeto(cuerpo)) return { kind: "sent" };
      const guardadas = cuerpo["dependencies_stored"];
      return {
        kind: cuerpo["status"] === "unchanged" ? "unchanged" : "created",
        // Solo un booleano cuenta; un servidor viejo no manda el campo.
        ...(typeof guardadas === "boolean" ? { dependenciesStored: guardadas } : {}),
      };
    }
    return errorDeHttp(res.status, cuerpo, retryAfter);
  } catch (e) {
    if (esTiempoAgotado(e, vencido)) {
      // Decisión 5 y aclaración 1: con cabeceras recibidas, el código HTTP manda; el cuerpo queda «sin detalle».
      if (status === undefined) return { kind: "timeout" };
      if (status >= 200 && status < 300) return { kind: "accepted-timeout" };
      return errorDeHttp(status, null, retryAfter);
    }
    if (esRedireccion(e)) return { kind: "redirect" };
    return { kind: "network", cause: causaVisible(codigoDeRed(e)) };
  } finally {
    clearTimeout(reloj);
    if (!control.signal.aborted) control.abort();
  }
}

const pct = (p: number | null) => (p === null ? "sin casillas" : `${p} %`);

/** Mensaje y código de salida de cada resultado (§5.5). `stderr` va sin «Error: ». */
export function describeOutcome(
  o: PushOutcome,
  ctx: { origin: string; projectId: string; name: string; percent: number | null; timeoutMs: number },
): { exit: 0 | 1 | 3; stdout?: string; stderr?: string; aviso?: string } {
  switch (o.kind) {
    case "created":
      return { exit: 0, stdout: `Enviado a ${ctx.origin}: «${sanitize(ctx.name)}» ${pct(ctx.percent)}.` };
    case "unchanged":
      return { exit: 0, stdout: "Sin cambios desde el último envío; el tablero lo marca como confirmado." };
    case "sent":
      return { exit: 0, stdout: `Enviado a ${ctx.origin}.` };
    case "redirect":
      return {
        exit: 1,
        stderr: "el servidor respondió con una redirección y Kairos no la sigue; revisa «server» en kairos.json. El token no salió hacia otro sitio.",
      };
    case "timeout":
      // S1: el servidor pudo haberlo recibido; nunca se dice que no se envió nada.
      return { exit: 3, stderr: `${ctx.origin} no respondió en ${Math.round(ctx.timeoutMs / 1000)} s; no se sabe si recibió el envío.` };
    case "accepted-timeout":
      return { exit: 0, aviso: `${ctx.origin} aceptó el envío pero no terminó de responder en ${Math.round(ctx.timeoutMs / 1000)} s.` };
    case "network":
      return { exit: 3, stderr: `no se pudo conectar con ${ctx.origin} (${sanitize(o.cause)}).` };
    case "http":
      break;
  }
  const { status } = o;
  const msg = o.message ?? "sin detalle";
  if (status === 401) {
    return { exit: 1, stderr: `el servidor rechazó el token (401). Si lo rotaste, vuelve a usar «kairos link ${ctx.projectId}».` };
  }
  if (status === 403 && o.code === "project_mismatch") {
    return { exit: 1, stderr: `el token es de otro proyecto, no de «${ctx.projectId}». Revisa KAIROS_TOKEN o usa «kairos link».` };
  }
  if (status === 413) return { exit: 1, stderr: `el servidor rechazó el snapshot por tamaño: ${msg}` };
  if (status === 422) {
    if (o.code === "unsupported_schema") {
      return { exit: 1, stderr: `el servidor rechazó el snapshot: ${msg}\nActualiza el CLI: npm i -g kairos-board@latest` };
    }
    const lineas = (o.details ?? []).map((d) => `\n  ${d.path}: ${d.message}`).join("");
    return { exit: 1, stderr: `el servidor rechazó el snapshot: ${msg}${lineas}` };
  }
  if (status === 429) {
    const min = Math.max(1, Math.ceil((o.retryAfter ?? 60) / 60));
    return { exit: 3, stderr: `demasiados envíos; el servidor pide esperar ${min} min. El tablero conserva tu último envío aceptado.` };
  }
  if (status >= 500) return { exit: 3, stderr: `el servidor no respondió bien (HTTP ${status}). Vuelve a intentarlo más tarde.` };
  return { exit: 1, stderr: `el servidor respondió HTTP ${status}: ${msg}` };
}

// --- El comando ---

const HOOK_TIMEOUT_MS = 5000;
const TIMEOUT_MS = 15000;

/** Resultado de un paso de push: sigue, o termina con un código (el mensaje ya quedó en la consola). */
type Fin = { fin: number };

/** --dir (§5.5 paso 1 y decisión 7): relativa, sin `..`, dentro de cwd y existente. */
async function raizDeBusqueda(c: Consola, cwd: string, dir: string | undefined): Promise<string | Fin> {
  if (dir === undefined) return cwd;
  const partes = dir.split(/[\\/]/);
  const destino = resolve(cwd, dir);
  if (dir === "" || isAbsolute(dir) || partes.includes("..") || !isInside(cwd, destino)) {
    c.uso("--dir debe ser una ruta dentro de la carpeta actual.");
    return { fin: 2 };
  }
  try {
    if ((await stat(destino)).isDirectory()) return destino;
  } catch {
    // Se informa abajo.
  }
  c.error(`no existe la carpeta «${sanitize(dir)}».`);
  return { fin: 1 };
}

async function leerTokens(deps: DepsH1): ReturnType<typeof readCredentials> {
  let ruta: string;
  try {
    ruta = credentialsPath(deps.env, deps.platform, deps.homedir());
  } catch (e) {
    if (e instanceof CredentialsError) return { ok: false, message: e.message };
    throw e;
  }
  return readCredentials(ruta, deps.platform);
}

/** Rebase en curso: existe la ruta de rebase-merge o la de rebase-apply (solo rev-parse). */
async function rebaseEnCurso(deps: DepsH1, root: string): Promise<boolean> {
  for (const nombreRuta of ["rebase-merge", "rebase-apply"]) {
    const salida = await deps.git(["rev-parse", "--path-format=absolute", "--git-path", nombreRuta], root);
    const ruta = salida?.replace(/\r?\n$/, "");
    if (ruta === undefined || ruta === "" || !isAbsolute(ruta)) continue;
    try {
      await lstat(ruta);
      return true;
    } catch {
      // No existe: sigue.
    }
  }
  return false;
}

export async function runPush(cmd: Extract<Command, { kind: "push" }>, depsBase: Deps): Promise<number> {
  const deps = depsH1(depsBase);
  if (!cmd.hook) return pushNormal(cmd, deps, consola(deps.stderr));

  // --hook: implica --quiet, nunca falla (salida 0) y deja como mucho una línea en stderr.
  if (deps.env["KAIROS_SKIP_HOOK"] === "1") return 0;
  const capturada = consolaCapturada();
  let code: number;
  let avisoFinal: string | null = null;
  try {
    code = await pushNormal({ ...cmd, quiet: true }, deps, capturada, (m) => {
      avisoFinal = m;
    });
  } catch (e) {
    // Ni un error inesperado bloquea el commit. El mensaje se sanea; nunca lleva el token (no va en excepciones).
    capturada.error(`error inesperado: ${sanitize((e instanceof Error ? e.message : String(e)).split("\n")[0] ?? "")}`);
    code = 1;
  }
  // Con salida 0 solo hay línea si llegó el aviso de la decisión 5 (aclaración 1).
  const motivo = code !== 0 ? (capturada.motivo() ?? `salida ${code}`) : avisoFinal;
  if (motivo !== null) {
    deps.stderr(sanitize(`Aviso: kairos no envió el avance: ${motivo}. El commit sí quedó; reintenta con «kairos push».`) + "\n");
  }
  return 0;
}

/** `avisoHook` recibe, con --hook, el aviso de la decisión 5 para la línea única (sin el punto final). */
async function pushNormal(
  cmd: Extract<Command, { kind: "push" }>,
  deps: DepsH1,
  base: Consola,
  avisoHook?: (motivo: string) => void,
): Promise<number> {
  const c = cmd.quiet ? sinAvisos(base) : base;

  const busqueda = await raizDeBusqueda(c, deps.cwd, cmd.dir);
  if (typeof busqueda !== "string") return busqueda.fin;
  const { root, configPath } = await findRoot(busqueda);

  if (cmd.hook) {
    // No es un proyecto de Kairos, o hay un rebase en curso: silencio.
    if (configPath === null) return 0;
    if (await rebaseEnCurso(deps, root)) return 0;
  }

  // 2. Configuración, como status.
  const config = await leerConfig(c, root, configPath);
  if (!config.ok) return config.code;
  const server = config.value.server ?? DEFAULT_SERVER;
  const origin = serverOrigin(server);
  const projectId = config.value.project_id;

  // 3. Sin vincular.
  if (projectId === undefined && !cmd.dryRun) {
    c.error("este proyecto no está vinculado a un tablero. Crea el proyecto en el tablero y usa «kairos link <id>». No se envió nada.");
    return 1;
  }

  // 4. Token. credentials.json solo se lee si no hay KAIROS_TOKEN y el proyecto está vinculado.
  let token: string | null = null;
  const delEntorno = deps.env["KAIROS_TOKEN"];
  let tokens: Record<string, string> = {};
  if ((delEntorno === undefined || delEntorno === "") && projectId !== undefined) {
    const leidas = await leerTokens(deps);
    if (!leidas.ok) {
      if (!cmd.dryRun) {
        c.error(leidas.message);
        return 1;
      }
      c.aviso(leidas.message);
    } else {
      tokens = leidas.tokens;
      // Los avisos de permisos se ven también con --quiet; con --hook no (una sola línea).
      for (const n of leidas.notes) (cmd.hook ? c : base).aviso(n);
    }
  }
  const t = resolveToken({ server, ...(projectId !== undefined ? { projectId } : {}), env: deps.env, tokens });
  if (t.ok) token = t.token;
  else if (!cmd.dryRun) {
    c.error(t.message);
    return 1;
  } else if (delEntorno !== undefined && delEntorno !== "") {
    c.aviso(t.message);
  }

  // 5. El snapshot, con la misma función que status --dry-run.
  const r = await prepareSnapshot(c, deps, root, configPath, config.value, { dryRun: cmd.dryRun });
  if (!r.ok) return r.code;
  const { snapshot, problems, depsLinea } = r.value;
  if (problems.length > 0) {
    errorDeLimites(c, problems);
    return 1;
  }
  const body = renderSnapshotJson(snapshot);
  const bytes = Buffer.byteLength(body, "utf8");
  const kib = Math.ceil(bytes / 1024);

  // 7. --dry-run: los mismos bytes en stdout y el destino en stderr.
  if (cmd.dryRun) {
    deps.stdout(body);
    if (depsLinea !== null && !cmd.quiet) base.crudo(depsLinea + "\n");
    base.crudo(`Se enviaría a ${origin} · proyecto ${projectId ?? "sin vincular"} · token: ${token !== null ? "presente" : "ausente"}\n`);
    if (bytes > MAX_SNAPSHOT_BYTES) {
      base.aviso(`el snapshot pesa ${kib} KiB; el servidor acepta hasta 128 KiB y lo rechazaría.`);
    }
    return 0;
  }

  // 6. Tamaño.
  if (bytes > MAX_SNAPSHOT_BYTES) {
    c.error(`el snapshot pesa ${kib} KiB y el servidor acepta hasta 128 KiB; usa detail «summary». No se envió nada.`);
    return 1;
  }
  if (token === null || projectId === undefined) return 1; // No pasa: los pasos 3 y 4 ya terminaron.

  // 8. Envío.
  const timeoutMs = cmd.hook ? HOOK_TIMEOUT_MS : TIMEOUT_MS;
  const outcome = await sendSnapshot({ url: `${server}/v1/snapshots`, token, projectId, body, timeoutMs, fetch: deps.fetch });
  const d = describeOutcome(outcome, {
    origin,
    projectId,
    name: snapshot.project.name,
    percent: snapshot.project.percent,
    timeoutMs,
  });
  if (d.stderr !== undefined) c.error(d.stderr);
  if (depsLinea !== null && !cmd.quiet) {
    const apagado = "dependenciesStored" in outcome && outcome.dependenciesStored === false;
    base.crudo(depsLinea + (apagado ? RADAR_APAGADO : "") + "\n");
  }
  if (d.aviso !== undefined) {
    // Decisión 5: --quiet no lo oculta. Con --hook va como motivo de la línea única de §5.5 (aclaración 1).
    if (avisoHook !== undefined) avisoHook(d.aviso.replace(/\.$/, ""));
    else base.aviso(d.aviso);
  }
  if (d.stdout !== undefined && !cmd.quiet) deps.stdout(d.stdout + "\n");
  return d.exit;
}
