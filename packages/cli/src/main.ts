// Orquesta los comandos. Recibe todo lo externo en `deps`; solo cli.ts conecta esto con `process`.
import { lstat, rm, stat, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import type { Detail } from "@kairos-board/roadmap";
import { parseCommand, UsageError, type Command } from "./args.js";
import { CONFIG_FILE, DEFAULT_CONFIG, MAX_TRACKS, normalizeTrackPath, serializeConfig, type KairosConfig } from "./config.js";
import { consola, type Consola } from "./consola.js";
import { desfase, type Deps } from "./deps.js";
import { runHook } from "./hook.js";
import { findConfigDir, findRoot, hasGit } from "./io.js";
import { checkSnapshot } from "./limits.js";
import { runLink } from "./link.js";
import { runPush } from "./push.js";
import { renderInitReport, renderMismatch, renderProblems, renderSnapshotJson, renderStatus } from "./render.js";
import { buildSnapshot, type TrackSource } from "./snapshot.js";
import { avisar, errorDeLimites, leerConfig, leerPistas, prepareSnapshot } from "./snapshot-body.js";
import { sanitize } from "./text.js";
import { localDate } from "./time.js";
import { roadmapTemplate, validateProjectName } from "./template.js";
import { CLI_VERSION } from "./version.js";

export type { Deps, StdinLike } from "./deps.js";

const AYUDA = `kairos: calcula el avance de tus ROADMAP.md y lo envía a tu tablero.

Uso:
  kairos init [--project <nombre>] [--detail summary|full] [--track <ruta>]...
      Crea ROADMAP.md (si falta) y kairos.json en la carpeta actual.
  kairos status [--dry-run] [--detail summary|full] [--today AAAA-MM-DD]
      Muestra el avance. Con --dry-run imprime el JSON exacto que se enviaría.
  kairos link <project_id> [--server <url>]
      Vincula esta carpeta con un proyecto del tablero. Pide el token sin mostrarlo.
  kairos push [--dry-run] [--quiet] [--dir <ruta>]
      Envía el avance al tablero. Con --dry-run muestra lo que se enviaría, sin enviarlo.
      --dir busca el proyecto en una subcarpeta de la actual.
  kairos hook install | uninstall
      Agrega o quita el envío automático en el post-commit de git.
  kairos --help | -h
  kairos --version | -v

Variables de entorno:
  KAIROS_TOKEN      Token para push, en lugar del que guarda link (por ejemplo, un secreto de CI).
  KAIROS_SERVER     Servidor para el que vale KAIROS_TOKEN, si no es el predeterminado.
  KAIROS_SKIP_HOOK  Con 1, el hook de post-commit no envía nada.

Formato del ROADMAP: https://github.com/kairos-board/kairos-board/blob/main/spec/roadmap-v1.md
`;

export async function main(argv: string[], deps: Deps): Promise<number> {
  const c = consola(deps.stderr);
  let cmd: Command;
  try {
    cmd = parseCommand(argv);
  } catch (e) {
    if (e instanceof UsageError) {
      c.uso(e.message);
      return 2;
    }
    throw e;
  }

  try {
    switch (cmd.kind) {
      case "help":
        deps.stdout(AYUDA);
        return 0;
      case "version":
        deps.stdout(`kairos-board ${CLI_VERSION}\n`);
        return 0;
      case "init":
        return await runInit(cmd, deps);
      case "status":
        return await runStatus(cmd, deps);
      case "push":
        return await runPush(cmd, deps);
      case "link":
        return await runLink(cmd, deps);
      case "hook":
        return await runHook(cmd, deps);
    }
  } catch (e) {
    if (e instanceof UsageError) {
      c.uso(e.message);
      return 2;
    }
    // Nunca se imprime un token: los mensajes de error inesperados se sanean y no llevan cabeceras ni cuerpos.
    const m = sanitize((e instanceof Error ? e.message : String(e)).replace(/\.$/, ""));
    c.crudo(`Error inesperado: ${m}.\n`);
    if (deps.env["KAIROS_DEBUG"] === "1" && e instanceof Error && e.stack) c.crudo(e.stack + "\n");
    return 1;
  }
}

// --- kairos status ---

export async function runStatus(cmd: Extract<Command, { kind: "status" }>, deps: Deps): Promise<number> {
  const c = consola(deps.stderr);
  const { root, configPath } = await findRoot(deps.cwd);

  const config = await leerConfig(c, root, configPath);
  if (!config.ok) return config.code;

  const r = await prepareSnapshot(c, deps, root, configPath, config.value, {
    ...(cmd.detail !== undefined ? { detail: cmd.detail } : {}),
    ...(cmd.today !== undefined ? { today: cmd.today } : {}),
    dryRun: cmd.dryRun,
  });
  if (!r.ok) return r.code;
  const { snapshot, problems, depsLinea } = r.value;

  if (cmd.dryRun) {
    if (problems.length > 0) {
      errorDeLimites(c, problems);
      return 1;
    }
    deps.stdout(renderSnapshotJson(snapshot));
    if (depsLinea !== null) c.crudo(depsLinea + "\n");
    return 0;
  }
  deps.stdout(renderStatus(snapshot));
  if (problems.length > 0) c.crudo("Aviso: este snapshot no se podría enviar:\n" + renderProblems(problems));
  return 0;
}

// --- kairos init ---

const ROADMAP = "ROADMAP.md";

/** Pistas de --track: normalizadas, sin repetir y como máximo 20 (errores de uso, decisión 11). */
function pistasDeOpcion(tracks: string[]): string[] {
  if (tracks.length > MAX_TRACKS) throw new UsageError(`--track admite como máximo ${MAX_TRACKS} rutas.`);
  const salida: string[] = [];
  for (const t of tracks) {
    const n = normalizeTrackPath(t);
    if (n === null) {
      throw new UsageError(`la ruta «${sanitize(t)}» de --track no es válida: debe ser relativa a la raíz del proyecto, con «/» y sin «..».`);
    }
    if (salida.includes(n)) throw new UsageError(`la pista «${sanitize(n)}» aparece más de una vez en --track.`);
    salida.push(n);
  }
  return salida;
}

type EstadoArchivo = "missing" | "exists" | "broken-link";

async function estadoArchivo(ruta: string): Promise<EstadoArchivo> {
  let enlace: boolean;
  try {
    enlace = (await lstat(ruta)).isSymbolicLink();
  } catch {
    return "missing";
  }
  if (!enlace) return "exists";
  try {
    await stat(ruta);
    return "exists";
  } catch {
    return "broken-link";
  }
}

async function escribirNuevo(c: Consola, ruta: string, nombre: string, texto: string): Promise<boolean> {
  try {
    await writeFile(ruta, texto, { flag: "wx" });
    return true;
  } catch (e) {
    c.error(`no se pudo escribir «${nombre}»: ${sanitize((e instanceof Error ? e.message : String(e)).replace(/\.$/, ""))}.`);
    return false;
  }
}

export async function runInit(cmd: Extract<Command, { kind: "init" }>, deps: Deps): Promise<number> {
  const c = consola(deps.stderr);
  const dir = resolve(deps.cwd);
  const nombreCarpeta = basename(dir);
  const now = deps.now();

  // 1. Nunca se sobrescribe kairos.json.
  const configPath = join(dir, CONFIG_FILE);
  if ((await estadoArchivo(configPath)) !== "missing") {
    c.error("ya existe kairos.json en esta carpeta; Kairos ya está iniciado. Edítalo para cambiar las pistas o el detalle.");
    return 1;
  }

  // Los errores de uso (--project, --track) se revisan antes de tocar nada.
  const project = cmd.project?.trim();
  if (cmd.project !== undefined) {
    const error = validateProjectName(cmd.project);
    if (error !== null) throw new UsageError(error);
  }
  const deOpcion = pistasDeOpcion(cmd.tracks);

  // 2. Aviso si un ancestro ya tiene kairos.json (hasta la parada de §1.3).
  if (!(await hasGit(dir))) {
    const ancestro = await findConfigDir(resolve(dir, ".."));
    if (ancestro !== null && ancestro !== dir) {
      c.aviso(`ya hay un kairos.json en ${sanitize(ancestro)}; esta carpeta será un proyecto aparte.`);
    }
  }

  // 3 y 4. Pistas y plantilla.
  let tracks: string[];
  let plantilla: string | null = null;
  const today = localDate(now, desfase(now));
  if (deOpcion.length === 0) {
    tracks = [ROADMAP];
    const estado = await estadoArchivo(join(dir, ROADMAP));
    if (estado === "broken-link") {
      c.error(`«${ROADMAP}» es un enlace simbólico roto; corrígelo o bórralo antes de usar kairos init.`);
      return 1;
    }
    if (estado === "missing") {
      const nombre = project ?? nombreCarpeta.trim();
      if (project === undefined) {
        const error = validateProjectName(nombre);
        if (error !== null) {
          c.error(error);
          return 1;
        }
      }
      plantilla = roadmapTemplate(nombre, today);
    }
  } else {
    tracks = deOpcion;
  }
  if (cmd.project !== undefined && plantilla === null) {
    c.aviso("se ignora --project porque los ROADMAP ya existen; el nombre sale de su «proyecto:».");
  }

  let fuentes: TrackSource[] = [];
  const existentes = plantilla === null ? tracks : [];
  if (existentes.length > 0) {
    const r = await leerPistas(
      c,
      dir,
      existentes,
      (f) => `no existe «${sanitize(f)}». init solo crea ROADMAP.md; usa --track con archivos que ya existen.`,
      "opcion",
    );
    if (!r.ok) return r.code;
    fuentes = r.value;
  }
  if (plantilla !== null) fuentes = [{ file: ROADMAP, text: plantilla }];

  // 5. Mismo camino que status: si el snapshot no se podría generar, no se escribe nada.
  const detail: Detail = cmd.detail ?? DEFAULT_CONFIG.detail;
  const r = buildSnapshot({ tracks: fuentes, rootName: nombreCarpeta, detail, now, offsetMinutes: desfase(now) });
  if (!r.ok) {
    c.crudo(renderMismatch(r.error));
    return 1;
  }
  const problems = checkSnapshot(r.snapshot);
  if (problems.length > 0) {
    errorDeLimites(c, problems);
    return 1;
  }

  // 6. Escritura con «wx»: falla si el archivo apareció entretanto.
  const created: string[] = [];
  if (plantilla !== null) {
    if (!(await escribirNuevo(c, join(dir, ROADMAP), ROADMAP, plantilla))) return 1;
    created.push(ROADMAP);
  }
  const config: KairosConfig = { version: 1, tracks, detail };
  if (!(await escribirNuevo(c, configPath, CONFIG_FILE, serializeConfig(config)))) {
    // No dejar media instalación: se borra la plantilla que se acaba de crear.
    if (plantilla !== null) await rm(join(dir, ROADMAP), { force: true });
    return 1;
  }
  created.push(CONFIG_FILE);

  avisar(c, r.snapshot, r.notes);
  // 7. Resumen.
  deps.stdout(renderInitReport({ created, registered: plantilla === null ? tracks : [], snapshot: r.snapshot }));
  return 0;
}
