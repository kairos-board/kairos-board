// Arma el snapshot kairos.snapshot/v1 a partir de las pistas ya leídas, puro (diseño §1.3, §1.8, §2 y §3.2).
// Toda la lógica del formato vive en @kairos-board/roadmap; aquí solo se juntan las pistas.
import {
  READER_NAME,
  READER_VERSION,
  ROADMAP_FORMAT,
  SNAPSHOT_SCHEMA,
  parseRoadmap,
  summarizeProject,
  summarizeTrack,
  type Detail,
  type Snapshot,
  type SnapshotDependency,
  type SnapshotWarning,
  type Track,
} from "@kairos-board/roadmap";
import { codePointLength, sanitize } from "./text.js";
import { localDate, rfc3339Local } from "./time.js";

export interface TrackSource {
  /** Ruta ya normalizada, relativa a la raíz, con `/`. */
  file: string;
  text: string;
}

export interface BuildInput {
  /** En el orden de la configuración. */
  tracks: TrackSource[];
  /** basename de la raíz, para pistas sin «proyecto:» (D9). */
  rootName: string;
  detail: Detail;
  now: Date;
  offsetMinutes: number;
  /** --today */
  today?: string;
  commit?: string;
  /** Dependencias del radar ya leídas y ordenadas (H2). Se copian tal cual si vienen y no están vacías. */
  dependencies?: SnapshotDependency[];
}

export interface ProjectMismatch {
  kind: "project-mismatch";
  tracks: { file: string; name: string; fromFolder: boolean }[];
}

export type BuildResult =
  | { ok: true; snapshot: Snapshot; notes: string[] }
  | { ok: false; error: ProjectMismatch };

export const MAX_WARNINGS = 100;
export const MAX_WARNING_CHARS = 500;

/** Recorta a 500 puntos de código: 499 + «…» (D15). */
function recortar(message: string): string {
  if (codePointLength(message) <= MAX_WARNING_CHARS) return message;
  return [...message].slice(0, MAX_WARNING_CHARS - 1).join("") + "…";
}

/** Construye el snapshot. `notes` son avisos del CLI que no van al snapshot (sin prefijo y ya saneados). */
export function buildSnapshot(input: BuildInput): BuildResult {
  const today = input.today ?? localDate(input.now, input.offsetMinutes);

  const leidas = input.tracks.map((src) => {
    const parsed = parseRoadmap(src.text);
    const declarado = parsed.frontmatter.project;
    return {
      src,
      parsed,
      name: declarado ?? input.rootName,
      fromFolder: declarado === null,
      track: summarizeTrack(parsed, { file: src.file, today, detail: input.detail }),
    };
  });

  const nombres = new Set(leidas.map((l) => l.name));
  const [nombre] = nombres;
  if (nombre === undefined || nombres.size > 1) {
    return {
      ok: false,
      error: {
        kind: "project-mismatch",
        tracks: leidas.map((l) => ({ file: l.src.file, name: l.name, fromFolder: l.fromFolder })),
      },
    };
  }

  const notes: string[] = [];
  for (const l of leidas) {
    if (l.parsed.milestones.length === 0) {
      notes.push(`${sanitize(l.src.file)} no tiene hitos (líneas «## H0 …»), así que su avance queda vacío.`);
    }
  }
  // Solo cuando ninguna pista declara el nombre: si alguna lo declara y coincide, el nombre no es «de la carpeta».
  if (leidas.every((l) => l.fromFolder)) {
    notes.push(
      `el proyecto se llama «${sanitize(nombre)}» por el nombre de la carpeta; ponle «proyecto:» en el ROADMAP si prefieres otro nombre en el tablero.`,
    );
  }
  const sinPista = leidas.filter((l) => l.parsed.frontmatter.track === null).length;
  if (sinPista >= 2) {
    notes.push(`${sinPista} pistas no tienen «pista:» en su frontmatter; el tablero solo las distinguirá por archivo.`);
  }

  const todos: SnapshotWarning[] = leidas.flatMap((l) =>
    l.parsed.warnings.map((w) => ({ file: l.src.file, line: w.line, message: recortar(w.message) })),
  );
  const warnings = todos.slice(0, MAX_WARNINGS);
  if (todos.length > MAX_WARNINGS) {
    notes.push(
      `hay ${todos.length - MAX_WARNINGS} avisos más que no se incluyen en el snapshot (máximo ${MAX_WARNINGS}).`,
    );
  }

  const tracks: Track[] = leidas.map((l) => l.track);
  // Orden de claves de §1.8; `commit` se omite si no hay.
  const snapshot: Snapshot = {
    schema: SNAPSHOT_SCHEMA,
    generated_at: rfc3339Local(input.now, input.offsetMinutes),
    today,
    detail: input.detail,
    reader: { name: READER_NAME, version: READER_VERSION, format: ROADMAP_FORMAT },
    ...(input.commit !== undefined ? { commit: input.commit } : {}),
    project: summarizeProject(nombre, tracks),
    tracks,
    warnings,
    ...(input.dependencies !== undefined && input.dependencies.length > 0 ? { dependencies: input.dependencies } : {}),
  };
  return { ok: true, snapshot, notes };
}
