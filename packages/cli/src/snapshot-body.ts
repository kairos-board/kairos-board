// Lo que comparten `status` y `push` para armar el snapshot (C8: push envía los mismos bytes que status --dry-run).
import { basename } from "node:path";
import type { Detail, Snapshot } from "@kairos-board/roadmap";
import type { Consola } from "./consola.js";
import { LINEA_AYUDA } from "./consola.js";
import { ConfigError, DEFAULT_CONFIG, parseConfig, type KairosConfig } from "./config.js";
import { desfase, salir, type Deps, type Paso } from "./deps.js";
import { gitCommit, readConfigBytes, readTracks, TrackReadError, trackProblemMessage, type TrackRead } from "./io.js";
import { AVISO_TAMANO, collectDependencies, lineaDependencias, NO_ENCONTRADO } from "./lockfiles/index.js";
import { checkSnapshot, type LimitProblem } from "./limits.js";
import { renderMismatch, renderProblems, renderSnapshotJson } from "./render.js";
import { MAX_SNAPSHOT_BYTES } from "./server.js";
import { buildSnapshot } from "./snapshot.js";
import { sanitize } from "./text.js";

/**
 * Lee las pistas. Dos rutas al mismo archivo salen con 1 si vienen de kairos.json y con 2 (error de uso, con la
 * línea de ayuda) si vienen de --track (auditoría, ambigüedad 1).
 */
export async function leerPistas(
  c: Consola,
  root: string,
  files: string[],
  missing: (f: string) => string,
  origen: "config" | "opcion",
): Promise<Paso<TrackRead[]>> {
  try {
    return { ok: true, value: await readTracks(root, files) };
  } catch (e) {
    if (!(e instanceof TrackReadError)) throw e;
    for (const p of e.problems) c.error(trackProblemMessage(p, missing));
    if (origen === "opcion" && e.problems.some((p) => p.kind === "same")) {
      c.crudo(`${LINEA_AYUDA}\n`);
      return salir(2);
    }
    return salir(1);
  }
}

/** Imprime los avisos del lector y las notas del CLI, en ese orden. */
export function avisar(c: Consola, snapshot: Snapshot, notes: string[]): void {
  for (const w of snapshot.warnings) c.aviso(`${sanitize(w.file)}:${w.line}: ${sanitize(w.message)}`);
  for (const n of notes) c.aviso(n);
}

export function errorDeLimites(c: Consola, problems: LimitProblem[]): void {
  c.crudo(
    "Error: el snapshot no cumple kairos.snapshot/v1 y no se generó:\n" +
      renderProblems(problems) +
      "Corrige el ROADMAP y vuelve a intentarlo.\n",
  );
}

/** Lee y valida kairos.json con la lectura segura de H0 (R4). Sin kairos.json, la configuración por defecto. */
export async function leerConfig(c: Consola, root: string, configPath: string | null): Promise<Paso<KairosConfig>> {
  if (configPath === null) return { ok: true, value: DEFAULT_CONFIG };
  // Se encontró con lstat: si falta, es un enlace roto.
  const leido = await readConfigBytes(root);
  if (!leido.ok) {
    c.error(trackProblemMessage(leido.problem, (f) => `«${f}» es un enlace simbólico roto; corrígelo o bórralo.`));
    return salir(1);
  }
  try {
    const r = parseConfig(leido.bytes.toString("utf8"));
    for (const n of r.notes) c.aviso(n);
    return { ok: true, value: r.config };
  } catch (e) {
    if (!(e instanceof ConfigError)) throw e;
    c.error(e.message);
    return salir(1);
  }
}

export interface Preparado {
  snapshot: Snapshot;
  problems: LimitProblem[];
  /** Línea informativa de las dependencias del radar (§1.5), sin prefijo; quien llama decide si la imprime. */
  depsLinea: string | null;
}

/**
 * Lee las pistas, calcula el commit y arma el snapshot, como `status` (§1.5). Imprime los errores y los avisos en
 * `c` en el mismo orden que siempre; quien llama decide si los avisos se callan.
 */
export async function prepareSnapshot(
  c: Consola,
  deps: Deps,
  root: string,
  configPath: string | null,
  config: KairosConfig,
  opts: { detail?: Detail; today?: string; dryRun?: boolean },
): Promise<Paso<Preparado>> {
  const detail: Detail = opts.detail ?? config.detail;
  const missing = (f: string) =>
    configPath === null
      ? `no se encontró ${sanitize(f)} en esta carpeta. Créalo con «kairos init» o lista tus pistas en kairos.json.`
      : `no se encontró la pista «${sanitize(f)}» listada en kairos.json.`;
  const pistas = await leerPistas(c, root, config.tracks, missing, "config");
  if (!pistas.ok) return pistas;

  const git = await gitCommit(root, pistas.value, deps.git);

  // H2: dependencias del radar. Una falla de lectura es un aviso, nunca impide el envío.
  const lectura = config.radar?.deps === false ? null : await collectDependencies(root, deps);

  const now = deps.now();
  const r = buildSnapshot({
    tracks: pistas.value,
    rootName: basename(root),
    detail,
    now,
    offsetMinutes: desfase(now),
    ...(opts.today !== undefined ? { today: opts.today } : {}),
    ...(git.commit !== undefined ? { commit: git.commit } : {}),
    ...(lectura !== null ? { dependencies: lectura.deps } : {}),
  });
  if (!r.ok) {
    c.crudo(renderMismatch(r.error));
    return salir(1);
  }
  avisar(c, r.snapshot, r.notes);
  if (git.note !== undefined) c.aviso(git.note);
  if (lectura !== null) for (const n of lectura.notes) c.aviso(n);

  let snapshot = r.snapshot;
  let depsLinea: string | null = null;
  if (lectura !== null) {
    if (snapshot.dependencies !== undefined && Buffer.byteLength(renderSnapshotJson(snapshot), "utf8") > MAX_SNAPSHOT_BYTES) {
      // M3: con dependencias pasa de 128 KiB; se envía el resto sin ellas (y sin la línea informativa).
      const { dependencies: _quitadas, ...sin } = snapshot;
      snapshot = sin;
      c.aviso(AVISO_TAMANO);
    } else if (lectura.deps.length > 0) {
      depsLinea = lineaDependencias(lectura);
    } else if (opts.dryRun === true && lectura.sources.length === 0 && lectura.notes.length === 0) {
      depsLinea = NO_ENCONTRADO;
    }
  }
  return { ok: true, value: { snapshot, problems: checkSnapshot(snapshot), depsLinea } };
}
