/** Tipos del lector. Los nombres siguen `kairos.snapshot/v1` (inglés); el formato de origen está en spec/roadmap-v1.md. */

export type Status = "active" | "paused" | "done";
export type Scope = "draft" | "defined";
export type DeadlineStatus = "met" | "overdue" | "at_risk" | "on_time";
export type Detail = "summary" | "full";

export interface Warning {
  /** Línea del archivo, contando desde 1. */
  line: number;
  message: string;
}

export interface Task {
  text: string;
  done: boolean;
  weight: number;
  external: boolean;
}

export interface ParsedMilestone {
  id: string;
  name: string;
  deadline: { date: string; firm: boolean } | null;
  tasks: Task[];
}

export interface ParsedRoadmap {
  frontmatter: {
    project: string | null;
    track: string | null;
    status: Status;
    scope: Scope;
    updated: string | null;
  };
  goal: string | null;
  milestones: ParsedMilestone[];
  radar: { key: string; value: string }[];
  warnings: Warning[];
}

export interface Milestone {
  id: string;
  name: string;
  percent: number | null;
  done: number;
  total: number;
  weight_done: number;
  weight_total: number;
  complete: boolean;
  deadline: { date: string; firm: boolean; status: DeadlineStatus } | null;
  /** Solo con detalle `full`. */
  tasks?: Task[];
}

export interface Next {
  milestone: string | null;
  task: string | null;
  waiting_on: string[];
  meanwhile: { milestone: string; task: string } | null;
}

export interface Track {
  name: string | null;
  file: string;
  status: Status;
  scope: Scope;
  updated: string | null;
  goal: string | null;
  percent: number | null;
  weight_done: number;
  weight_total: number;
  milestones: Milestone[];
  next: Next;
  external_pending: string[];
  radar: { key: string; value: string }[];
}

export interface ProjectSummary {
  name: string;
  scope: Scope;
  percent: number | null;
  weight_done: number;
  weight_total: number;
}

/** Aviso del lector dentro del snapshot: el `line` del lector más la pista de donde salió. */
export interface SnapshotWarning {
  file: string;
  line: number;
  message: string;
}

/** Dependencia directa leída de un lockfile (campo opcional `dependencies`; solo es un tipo, el lector no la calcula). */
export interface SnapshotDependency {
  ecosystem: "npm" | "PyPI";
  name: string;
  /** Versión exacta, o null si no está fijada. */
  version: string | null;
  dev: boolean;
}

/** Contrato `kairos.snapshot/v1` (spec/snapshot-v1.schema.json). */
export interface Snapshot {
  schema: "kairos.snapshot/v1";
  generated_at: string;
  today: string;
  detail: Detail;
  reader: { name: string; version: string; format: "roadmap/v1" };
  /** Se omite (no es null) cuando no hay commit. */
  commit?: string;
  project: ProjectSummary;
  tracks: Track[];
  warnings: SnapshotWarning[];
  /** Se omite cuando no hay dependencias que mandar (radar apagado, sin lockfiles o sin cabida). */
  dependencies?: SnapshotDependency[];
}
