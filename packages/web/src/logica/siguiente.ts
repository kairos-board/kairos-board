// Siguiente tarea de un proyecto («Para hoy» y tarjetas; h1-web.md §5.4).
import type { Milestone, Track } from "../api/tipos";
import type { Fila } from "./urgencia";

export const TAREA_SIN_TEXTO = "(tarea sin texto)";
export const SIN_TAREA_PENDIENTE = "sin tarea pendiente";

export type Siguiente =
  | { k: "tarea"; track: Track; tarea: string; hito: string }
  | { k: "mientras"; track: Track; tarea: string; hito: string; esperando: string[] }
  | { k: "esperando"; track: Track; esperando: string[]; hito: string }
  | { k: "nada" };

/** Primer hito no completo con ese nombre (los nombres pueden repetirse). */
export function hitoPorNombre(track: Track, nombre: string | null): Milestone | null {
  if (nombre === null) return null;
  return track.milestones.find((m) => !m.complete && m.name === nombre) ?? null;
}

export function hitoDeSiguiente(track: Track): Milestone | null {
  return hitoPorNombre(track, track.next.milestone);
}

/** Pistas candidatas: activas (o todas si el proyecto está inactivo), con la de la fecha más urgente primero. */
export function pistasCandidatas(f: Fila): Track[] {
  const tracks = f.proyecto.snapshot.tracks;
  const base = f.inactivo ? tracks : tracks.filter((t) => t.status === "active");
  const urgente = f.primera?.track ?? null;
  return urgente !== null && base.includes(urgente) ? [urgente, ...base.filter((t) => t !== urgente)] : base;
}

export function siguienteDe(f: Fila): Siguiente {
  const pistas = pistasCandidatas(f);
  for (const track of pistas) {
    if (track.next.task !== null) {
      return {
        k: "tarea",
        track,
        tarea: track.next.task === "" ? TAREA_SIN_TEXTO : track.next.task,
        hito: hitoDeSiguiente(track)?.id ?? track.next.milestone ?? "",
      };
    }
  }
  for (const track of pistas) {
    const mt = track.next.meanwhile;
    if (mt !== null) {
      return {
        k: "mientras",
        track,
        tarea: mt.task === "" ? TAREA_SIN_TEXTO : mt.task,
        hito: hitoPorNombre(track, mt.milestone)?.id ?? mt.milestone,
        esperando: track.next.waiting_on,
      };
    }
  }
  for (const track of pistas) {
    if (track.next.waiting_on.length > 0) {
      return { k: "esperando", track, esperando: track.next.waiting_on, hito: hitoDeSiguiente(track)?.id ?? track.next.milestone ?? "" };
    }
  }
  return { k: "nada" };
}
