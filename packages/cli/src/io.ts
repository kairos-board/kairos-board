// Entrada y salida: sistema de archivos y git (diseño §1.3 y §2.3; seguridad §1, §3 y §6; seguridad-impl A1, B2–B4).
import { execFile, type ExecFileOptionsWithStringEncoding } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { constants, realpathSync } from "node:fs";
import { lstat, open, realpath, rename, rm, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";
import { CONFIG_FILE } from "./config.js";
import type { TrackSource } from "./snapshot.js";
import { sanitize } from "./text.js";

/** Ejecuta git con esos argumentos sobre el repo de `root`; devuelve stdout, o null si git falla por cualquier causa. */
export type GitRunner = (args: string[], root: string) => Promise<string | null>;

export const MAX_TRACK_BYTES = 1024 * 1024;

const codigo = (e: unknown): string | undefined =>
  typeof e === "object" && e !== null && "code" in e && typeof e.code === "string" ? e.code : undefined;

const mensaje = (e: unknown): string => (e instanceof Error ? e.message : String(e)).replace(/\.$/, "");

async function existe(ruta: string): Promise<boolean> {
  try {
    await lstat(ruta);
    return true;
  } catch {
    return false;
  }
}

async function realOResuelta(ruta: string): Promise<string> {
  try {
    return await realpath(ruta);
  } catch {
    return resolve(ruta);
  }
}

/** true si `hijo` es `padre` o está dentro de él (comparación de rutas, sin tocar el disco). */
export function isInside(padre: string, hijo: string): boolean {
  const rel = relative(resolve(padre), resolve(hijo));
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel));
}

// --- Raíz del proyecto ---

/**
 * Sube desde `realpath(start)` buscando kairos.json (§1.3, seguridad §6, seguridad-impl B3). Se detiene sin pasar
 * más arriba en la primera carpeta que tiene `.git` (archivo o carpeta, que sí se revisa), en la raíz del disco o
 * al llegar a `realpath(homedir())`, que nunca se revisa (decisión 6). Devuelve la carpeta que contiene
 * kairos.json, o null.
 */
export async function findConfigDir(start: string): Promise<string | null> {
  const home = await realOResuelta(homedir());
  let dir = await realOResuelta(start);
  for (;;) {
    if (dir === home) return null;
    if (await existe(join(dir, CONFIG_FILE))) return dir;
    if (await existe(join(dir, ".git"))) return null;
    const padre = dirname(dir);
    if (padre === dir) return null;
    dir = padre;
  }
}

export async function findRoot(cwd: string): Promise<{ root: string; configPath: string | null }> {
  const dir = await findConfigDir(cwd);
  if (dir === null) return { root: resolve(cwd), configPath: null };
  return { root: dir, configPath: join(dir, CONFIG_FILE) };
}

/** true si `dir` contiene `.git`: allí se detiene la búsqueda hacia arriba. */
export async function hasGit(dir: string): Promise<boolean> {
  return existe(join(dir, ".git"));
}

// --- Lectura segura de pistas y de kairos.json (seguridad §3, seguridad-impl B4, revisión R4) ---

export type TrackProblem =
  | { kind: "missing"; file: string }
  | { kind: "outside"; file: string }
  | { kind: "not-file"; file: string }
  | { kind: "too-big"; file: string }
  | { kind: "read"; file: string; detail: string }
  | { kind: "same"; file: string; other: string };

/** Una o más pistas no se pudieron leer. Quien la atrapa elige el texto de «missing» según el comando. */
export class TrackReadError extends Error {
  constructor(readonly problems: TrackProblem[]) {
    super(problems.map((p) => `${p.kind}: ${p.file}`).join("; "));
    this.name = "TrackReadError";
  }
}

/** Mensaje (sin prefijo) de un problema de lectura; `missing` lo pone quien llama. Los valores van saneados (B1). */
export function trackProblemMessage(p: TrackProblem, missing: (file: string) => string): string {
  const f = sanitize(p.file);
  switch (p.kind) {
    case "missing":
      return missing(p.file);
    case "outside":
      return `«${f}» apunta fuera del proyecto; Kairos solo lee archivos dentro de la raíz.`;
    case "not-file":
      return `«${f}» no es un archivo.`;
    case "too-big":
      return `«${f}» pesa más de 1 MiB.`;
    case "read":
      return `no se pudo leer «${f}»: ${sanitize(p.detail)}.`;
    case "same":
      return `«${f}» y «${sanitize(p.other)}» son el mismo archivo.`;
  }
}

export type SafeRead = { ok: true; bytes: Buffer; id: string } | { ok: false; problem: TrackProblem };

// O_NOFOLLOW no existe en Windows: allí se usa 0 y queda solo la comparación de dev e ino.
// dev e ino se leen siempre como bigint (W1): en NTFS el ino pasa de 2^53 y como número dos archivos distintos
// podrían dar el mismo double.
const NO_SEGUIR = typeof constants.O_NOFOLLOW === "number" ? constants.O_NOFOLLOW : 0;

/**
 * Lee `file` (relativo a `root`): su realpath debe quedar dentro del realpath de la raíz, ser un archivo regular y
 * pesar como máximo 1 MiB. Se abre con O_NONBLOCK (un FIFO nunca bloquea) y O_NOFOLLOW, y el `fstat` del
 * descriptor debe tener el mismo dev e ino que el `stat` de la ruta revisada: así no hay carrera entre la revisión
 * y la lectura. `id` identifica el archivo (dev:ino) para detectar dos rutas que llegan al mismo.
 */
export async function readFileInRoot(realRoot: string, root: string, file: string): Promise<SafeRead> {
  let real: string;
  try {
    real = await realpath(join(root, file));
  } catch (e) {
    if (codigo(e) === "ENOENT" || codigo(e) === "ENOTDIR") return { ok: false, problem: { kind: "missing", file } };
    return { ok: false, problem: { kind: "read", file, detail: mensaje(e) } };
  }
  const prefijo = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
  if (!real.startsWith(prefijo)) return { ok: false, problem: { kind: "outside", file } };

  let revisado;
  try {
    revisado = await stat(real, { bigint: true });
    if (!revisado.isFile()) return { ok: false, problem: { kind: "not-file", file } };
    if (revisado.size > BigInt(MAX_TRACK_BYTES)) return { ok: false, problem: { kind: "too-big", file } };
  } catch (e) {
    return { ok: false, problem: { kind: "read", file, detail: mensaje(e) } };
  }

  let fh;
  try {
    fh = await open(real, constants.O_RDONLY | constants.O_NONBLOCK | NO_SEGUIR);
  } catch (e) {
    // ELOOP: entre el realpath y el open, la ruta pasó a ser un enlace.
    if (codigo(e) === "ELOOP") return { ok: false, problem: { kind: "not-file", file } };
    return { ok: false, problem: { kind: "read", file, detail: mensaje(e) } };
  }
  try {
    const st = await fh.stat({ bigint: true });
    if (!st.isFile() || st.dev !== revisado.dev || st.ino !== revisado.ino) {
      return { ok: false, problem: { kind: "not-file", file } };
    }
    // Se lee como máximo 1 MiB + 1 byte, por si el archivo creció después del stat.
    const buf = Buffer.alloc(MAX_TRACK_BYTES + 1);
    let total = 0;
    for (;;) {
      const { bytesRead } = await fh.read(buf, total, buf.length - total, total);
      if (bytesRead === 0) break;
      total += bytesRead;
      if (total > MAX_TRACK_BYTES) return { ok: false, problem: { kind: "too-big", file } };
    }
    // Algunos sistemas de archivos (Windows) pueden dar ino 0: entonces se identifica por la ruta real.
    const id = st.ino !== 0n ? `${st.dev}:${st.ino}` : `ruta:${real}`;
    return { ok: true, bytes: buf.subarray(0, total), id };
  } catch (e) {
    return { ok: false, problem: { kind: "read", file, detail: mensaje(e) } };
  } finally {
    await fh.close();
  }
}

export type RegularRead =
  | { ok: true; bytes: Buffer; mode: number }
  | { ok: false; reason: "missing" | "symlink" | "not-file" | "too-big" }
  | { ok: false; reason: "read"; detail: string };

/**
 * Lee un archivo que debe ser regular y no un enlace (H1-6: la apertura de B4). `lstat` primero; después se abre
 * con O_NOFOLLOW y O_NONBLOCK, y el `fstat` del descriptor debe dar el mismo dev e ino que el `lstat`. Lee como
 * máximo `maxBytes` + 1 bytes. Sirve para credentials.json y para el post-commit, que están fuera de la raíz.
 */
export async function readRegularFile(ruta: string, maxBytes: number): Promise<RegularRead> {
  let revisado;
  try {
    revisado = await lstat(ruta, { bigint: true });
  } catch (e) {
    if (codigo(e) === "ENOENT" || codigo(e) === "ENOTDIR") return { ok: false, reason: "missing" };
    return { ok: false, reason: "read", detail: mensaje(e) };
  }
  if (revisado.isSymbolicLink()) return { ok: false, reason: "symlink" };
  if (!revisado.isFile()) return { ok: false, reason: "not-file" };
  if (revisado.size > BigInt(maxBytes)) return { ok: false, reason: "too-big" };

  let fh;
  try {
    fh = await open(ruta, constants.O_RDONLY | constants.O_NONBLOCK | NO_SEGUIR);
  } catch (e) {
    if (codigo(e) === "ELOOP") return { ok: false, reason: "symlink" };
    if (codigo(e) === "ENOENT") return { ok: false, reason: "missing" };
    return { ok: false, reason: "read", detail: mensaje(e) };
  }
  try {
    const st = await fh.stat({ bigint: true });
    if (!st.isFile() || st.dev !== revisado.dev || st.ino !== revisado.ino) return { ok: false, reason: "not-file" };
    const buf = Buffer.alloc(maxBytes + 1);
    let total = 0;
    for (;;) {
      const { bytesRead } = await fh.read(buf, total, buf.length - total, total);
      if (bytesRead === 0) break;
      total += bytesRead;
      if (total > maxBytes) return { ok: false, reason: "too-big" };
    }
    return { ok: true, bytes: buf.subarray(0, total), mode: Number(st.mode) };
  } catch (e) {
    return { ok: false, reason: "read", detail: mensaje(e) };
  } finally {
    await fh.close();
  }
}

/**
 * Escribe `texto` en `ruta` de forma atómica: archivo temporal `<ruta>.<8 hex>.tmp` en la misma carpeta, creado con
 * «wx» y el modo pedido (se fuerza con chmod, sin depender de la umask), y después `rename`. Si algo falla, borra
 * el temporal y relanza el error.
 */
export async function writeAtomic(ruta: string, texto: string, mode: number): Promise<void> {
  const tmp = `${ruta}.${randomBytes(4).toString("hex")}.tmp`;
  let creado = false;
  try {
    const fh = await open(tmp, "wx", mode);
    creado = true;
    try {
      await fh.chmod(mode);
      await fh.writeFile(texto, "utf8");
    } finally {
      await fh.close();
    }
    await rename(tmp, ruta);
  } catch (e) {
    if (creado) await rm(tmp, { force: true });
    throw e;
  }
}

/** Lee kairos.json de la raíz con la misma rutina que las pistas (revisión R4). */
export async function readConfigBytes(root: string): Promise<SafeRead> {
  return readFileInRoot(await realpath(root), root, CONFIG_FILE);
}

/** Pista leída: el texto para el snapshot y los bytes exactos para el blob del commit (B2). */
export interface TrackRead extends TrackSource {
  bytes: Buffer;
}

/**
 * Lee las pistas en orden. Si dos rutas llegan al mismo archivo (enlace, mayúsculas, enlace duro), lanza
 * TrackReadError solo con esos pares, nombrados en orden de aparición. Si no, y alguna pista falla, lanza
 * TrackReadError con todos los problemas (auditoría, aclaración 6: duplicados antes que existencia).
 */
export async function readTracks(root: string, files: string[]): Promise<TrackRead[]> {
  const realRoot = await realpath(root);
  const leidas: TrackRead[] = [];
  const problemas: TrackProblem[] = [];
  const iguales: TrackProblem[] = [];
  const vistos = new Map<string, string>();
  for (const file of files) {
    const r = await readFileInRoot(realRoot, root, file);
    if (!r.ok) {
      problemas.push(r.problem);
      continue;
    }
    const anterior = vistos.get(r.id);
    if (anterior !== undefined) iguales.push({ kind: "same", file: anterior, other: file });
    else vistos.set(r.id, file);
    leidas.push({ file, text: r.bytes.toString("utf8"), bytes: r.bytes });
  }
  if (iguales.length > 0) throw new TrackReadError(iguales);
  if (problemas.length > 0) throw new TrackReadError(problemas);
  return leidas;
}

// --- Commit (seguridad §1, seguridad-impl B2, revisión R3) ---

const SHA1 = /^[0-9a-f]{40}$/;

/** Id de blob de git: sha1("blob " + largo + "\0" + bytes). */
export function gitBlobId(bytes: Buffer): string {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

/**
 * SHA de HEAD si cada pista es idéntica a su blob en HEAD. Solo usa `git rev-parse`, que no refresca el índice
 * (nunca `status` ni `diff`). El blob se calcula sobre los mismos bytes del snapshot (B2) y se pide para la ruta
 * real relativa a la raíz real (R3): una pista que es un enlace se compara con el archivo al que apunta.
 */
export async function gitCommit(
  root: string,
  tracks: { file: string; bytes: Buffer }[],
  run: GitRunner,
): Promise<{ commit?: string; note?: string }> {
  const head = (await run(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"], root))?.trim();
  if (head === undefined || !SHA1.test(head)) return {};

  let realRoot: string;
  try {
    realRoot = await realpath(root);
  } catch {
    return {};
  }
  for (const { file, bytes } of tracks) {
    let rel: string;
    try {
      rel = relative(realRoot, await realpath(join(root, file)));
    } catch {
      return {};
    }
    if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) return {};
    const ruta = rel.split(sep).join("/");
    const blob = (await run(["rev-parse", "--verify", "--quiet", `${head}:./${ruta}`], root))?.trim();
    // Sin aviso: es lo normal cuando el ROADMAP vive fuera de git (excluido o nunca versionado).
    if (blob === undefined || !SHA1.test(blob)) return {};
    if (gitBlobId(bytes) !== blob) return { note: `no se incluye el commit porque ${sanitize(file)} tiene cambios sin commit.` };
  }
  return { commit: head };
}

/** Variables que podrían apuntar git a otro repo o inyectarle configuración (seguridad §1). */
const VARIABLES_GIT_QUITADAS = new Set(["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_CONFIG_PARAMETERS", "GIT_CONFIG_COUNT"]);

export function gitEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const limpio: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(env)) {
    if (VARIABLES_GIT_QUITADAS.has(k) || k.startsWith("GIT_CONFIG_KEY_") || k.startsWith("GIT_CONFIG_VALUE_")) continue;
    limpio[k] = v;
  }
  return limpio;
}

/** Lo que `cwdSeguro` lee del sistema; se inyecta en las pruebas para simular otra plataforma (W2). */
export interface EntornoCwd {
  /** Por defecto `process.platform`. */
  platform?: NodeJS.Platform;
  /** Por defecto `process.env`; de aquí sale `SystemRoot` en Windows. */
  env?: NodeJS.ProcessEnv;
  /** Por defecto la carpeta personal, la temporal y la de Node. */
  candidates?: string[];
  /** Por defecto `realpathSync.native`; si lanza, la candidata se descarta. */
  realpath?: (ruta: string) => string;
}

/**
 * Carpeta desde la que se ejecuta git (A1): nunca la raíz ni algo dentro de ella, porque en Windows el ejecutable
 * se busca primero en el `cwd` y un `git.exe` plantado en el repo se ejecutaría. Es el realpath de la primera de
 * la carpeta personal, la temporal y la de Node cuyo realpath quede fuera de la raíz (y de su realpath, si
 * existe); las que no se pueden resolver se descartan (W2). Si ninguna sirve: `SystemRoot` en Windows y, si no
 * hay, la raíz del disco.
 */
export function cwdSeguro(root: string, entorno: EntornoCwd = {}): string {
  const platform = entorno.platform ?? process.platform;
  const env = entorno.env ?? process.env;
  const candidatas = entorno.candidates ?? [homedir(), tmpdir(), dirname(process.execPath)];
  const resolver = entorno.realpath ?? ((ruta: string) => realpathSync.native(ruta));
  const intentar = (ruta: string): string | null => {
    try {
      return resolver(ruta);
    } catch {
      return null;
    }
  };
  const raices = [root];
  const raizReal = intentar(root);
  if (raizReal !== null && raizReal !== root) raices.push(raizReal);
  for (const c of candidatas) {
    const real = intentar(c);
    if (real !== null && !raices.some((r) => isInside(r, real))) return real;
  }
  const systemRoot = env.SystemRoot;
  if (platform === "win32" && systemRoot) return systemRoot;
  return parse(resolve(root)).root;
}

export interface GitInvocation {
  file: string;
  args: string[];
  options: ExecFileOptionsWithStringEncoding;
}

/** Arma la llamada a git, pura salvo por leer carpetas fijas del sistema: `-C <raíz>`, cwd seguro, sin shell, 3 s. */
export function gitInvocation(root: string, args: string[], env: NodeJS.ProcessEnv): GitInvocation {
  return {
    file: "git",
    args: ["-C", root, ...args],
    options: { cwd: cwdSeguro(root), env: gitEnv(env), timeout: 3000, windowsHide: true, encoding: "utf8", shell: false },
  };
}

/** GitRunner real: execFile sin shell según `gitInvocation`. */
export function realGit(env: NodeJS.ProcessEnv = process.env): GitRunner {
  return (args, root) =>
    new Promise((done) => {
      const inv = gitInvocation(root, args, env);
      execFile(inv.file, inv.args, inv.options, (error, stdout) => {
        done(error ? null : stdout);
      });
    });
}
