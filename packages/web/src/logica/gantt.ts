// Geometría del Gantt (h1-web.md §5.10, W19). Solo días y posiciones en % de la ventana: ningún porcentaje
// de avance se calcula aquí (el relleno de cada bloque es milestone.percent del snapshot, vía pctCss).
import type { HistoryDay, Milestone, Track } from "../api/tipos";
import { diaLocalDeInstante, diasEntre, partes, sumarDias } from "./fechas";
import { MESES_CORTOS } from "./formato";
import { esRiesgoAnticipado } from "./riesgo";
import { hitoDeSiguiente, SIN_TAREA_PENDIENTE, TAREA_SIN_TEXTO } from "./siguiente";

export const VENTANA_ATRAS = 45;
export const VENTANA_ADELANTE = 165;
export const X_HOY = (VENTANA_ATRAS / (VENTANA_ATRAS + VENTANA_ADELANTE)) * 100;

export interface Ventana {
  inicio: string;
  fin: string;
  dias: number;
}

export function ventana(hoy: string): Ventana {
  return { inicio: sumarDias(hoy, -VENTANA_ATRAS), fin: sumarDias(hoy, VENTANA_ADELANTE), dias: VENTANA_ATRAS + VENTANA_ADELANTE };
}

/** Posición en % de la ventana, sin recortar. */
export function x(iso: string, v: Ventana): number {
  return (diasEntre(v.inicio, iso) / v.dias) * 100;
}

const recortar = (n: number) => Math.min(100, Math.max(0, n));

/** Día 1 de cada mes en (inicio, fin]; enero lleva el año. */
export function marcasMes(v: Ventana): { iso: string; x: number; etiqueta: string }[] {
  const out: { iso: string; x: number; etiqueta: string }[] = [];
  let [a, m] = partes(v.inicio);
  for (;;) {
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
    const iso = `${a}-${String(m).padStart(2, "0")}-01`;
    if (iso > v.fin) break;
    out.push({ iso, x: x(iso, v), etiqueta: m === 1 ? `${MESES_CORTOS[0]} ${a}` : MESES_CORTOS[m - 1]! });
  }
  return out;
}

export interface Bloque {
  milestoneIndex: number;
  hito: Milestone;
  desde: string;
  hasta: string;
  izq: number;
  ancho: number;
  cortadoInicio: boolean;
  cortadoFin: boolean;
  angosto: boolean;
  medio: boolean;
  esPrimero: boolean;
  /** El hito vence el mismo día o antes que el anterior: se dibuja desde fecha − 7 (§5.10). */
  semanaPrevia: boolean;
  banderinInicio: boolean;
  banderinFin: boolean;
  retraso: { izq: number; ancho: number } | null;
  esSiguiente: boolean;
  riesgo: boolean;
}

export type Pildora = {
  k: "siguiente" | "mientras" | "esperando" | "pausa";
  texto: string;
  hitoDestino: string | null;
  x: number;
  aDerecha: boolean;
  conTallo: boolean;
};

export interface GeometriaPista {
  poste: { x: number; cortado: boolean } | null;
  bloques: Bloque[];
  sinFecha: { n: number; x: number | null } | null;
  sinFechas: boolean;
  remate: { x: number } | null;
  pildora: Pildora | null;
}

export function inicioProyecto(days: HistoryDay[] | null, createdAt: string): { dia: string; fuente: "primer_push" | "alta" } {
  const primero = days?.[0];
  return primero !== undefined ? { dia: primero.day, fuente: "primer_push" } : { dia: diaLocalDeInstante(createdAt), fuente: "alta" };
}

function pildoraDe(track: Track, hoy: string, v: Ventana, inactivo: boolean): Pildora | null {
  const n = track.next;
  let base: Omit<Pildora, "x" | "aDerecha"> | null;
  if (inactivo) {
    base = { k: "pausa", texto: n.task === null ? SIN_TAREA_PENDIENTE : n.task || TAREA_SIN_TEXTO, hitoDestino: n.milestone, conTallo: true };
  } else if (n.task !== null) {
    base = { k: "siguiente", texto: n.task || TAREA_SIN_TEXTO, hitoDestino: n.milestone, conTallo: true };
  } else if (n.meanwhile !== null) {
    base = { k: "mientras", texto: n.meanwhile.task || TAREA_SIN_TEXTO, hitoDestino: n.meanwhile.milestone, conTallo: false };
  } else if (n.milestone !== null) {
    base = { k: "esperando", texto: n.waiting_on.join(" y "), hitoDestino: n.milestone, conTallo: true };
  } else {
    base = null;
  }
  if (base === null) return null;

  let px = x(hoy, v);
  const sig = hitoDeSiguiente(track);
  if (sig !== null && sig.deadline !== null) {
    const idx = track.milestones.indexOf(sig);
    const anterior = track.milestones
      .slice(0, idx)
      .filter((m) => m.deadline !== null)
      .at(-1);
    if (anterior?.deadline && anterior.deadline.date > hoy) px = x(anterior.deadline.date, v);
  }
  px = recortar(px);
  return { ...base, x: px, aDerecha: px > 68 };
}

export function geometriaPista(track: Track, inicio: string, hoy: string, v: Ventana, inactivo: boolean): GeometriaPista {
  const conFecha = track.milestones.map((m, i) => ({ m, i })).filter(({ m }) => m.deadline !== null);
  const pildora = pildoraDe(track, hoy, v, inactivo);
  if (conFecha.length === 0) return { poste: null, bloques: [], sinFecha: null, sinFechas: true, remate: null, pildora };

  const siguiente = inactivo ? null : hitoDeSiguiente(track);
  const xHoy = x(hoy, v);
  const bloques: Bloque[] = [];
  let previo = inicio;
  conFecha.forEach(({ m, i }, k) => {
    const hasta = m.deadline!.date;
    const semanaPrevia = !(previo < hasta);
    const desde = semanaPrevia ? sumarDias(hasta, -7) : previo;
    previo = hasta;
    const a = x(desde, v);
    const z = x(hasta, v);
    if (z < 0 || a > 100) return;
    const izq = recortar(a);
    const ancho = recortar(z) - izq;
    const vencido = m.deadline!.status === "overdue";
    bloques.push({
      milestoneIndex: i,
      hito: m,
      desde,
      hasta,
      izq,
      ancho,
      cortadoInicio: a < 0,
      cortadoFin: z > 100,
      angosto: ancho < 3.4,
      medio: ancho < 9,
      esPrimero: k === 0,
      semanaPrevia,
      banderinInicio: k === 0 && a >= 0 && ancho >= 12,
      banderinFin: z <= 100,
      retraso: vencido ? { izq: recortar(z), ancho: Math.max(0, recortar(xHoy) - recortar(z)) } : null,
      esSiguiente: siguiente !== null && m === siguiente,
      riesgo: !inactivo && esRiesgoAnticipado(m, hoy),
    });
  });

  const xInicio = x(inicio, v);
  const xFin = x(conFecha.at(-1)!.m.deadline!.date, v);
  const nSinFecha = track.milestones.length - conFecha.length;
  const sinFecha = nSinFecha > 0 ? { n: nSinFecha, x: xFin > 84 ? null : recortar(xFin) } : null;
  return {
    poste: { x: recortar(xInicio), cortado: xInicio < 0 },
    bloques,
    sinFecha,
    sinFechas: false,
    remate: sinFecha === null && xFin < 88 ? { x: recortar(xFin) } : null,
    pildora,
  };
}

/** Desplazamiento inicial para que hoy quede a la vista en móvil. */
export function scrollInicial(anchoEtiquetas: number, anchoInterior: number, anchoVisible: number): number {
  const tx = anchoEtiquetas + ((anchoInterior - anchoEtiquetas) * X_HOY) / 100;
  return tx > anchoVisible * 0.6 ? tx - anchoEtiquetas - 24 : 0;
}

export interface DOMRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const MARGEN_FICHA = 8;

/**
 * Posición (fixed, en px) de la ficha, como en el prototipo D2 (showTip): alineada con el borde izquierdo del botón
 * y recortada para no salir por la derecha; 8 px encima del botón y, si ahí no cabe, 8 px debajo. Nunca queda a
 * menos de 8 px del borde izquierdo de la vista.
 */
export function posicionFicha(boton: DOMRectLike, ficha: { w: number; h: number }, vista: { w: number; h: number }): { left: number; top: number } {
  const m = MARGEN_FICHA;
  const left = Math.max(m, Math.min(boton.left, vista.w - ficha.w - m));
  const arriba = boton.top - ficha.h - m;
  const top = arriba < m ? boton.top + boton.height + m : arriba;
  return { left, top };
}

/** milestone.percent → "N%" para CSS: entero 0–100 recortado; null o no numérico → "0%". */
export function pctCss(p: number | null): string {
  if (p === null || !Number.isFinite(p)) return p !== null && p > 0 ? "100%" : "0%";
  const n = Math.round(recortar(p));
  return `${n === 0 ? 0 : n}%`;
}

/** Ancho de cada segmento de la barra (en % del total) según su weight_total; peso 0 cuenta como 0,3. */
export function anchosSegmentos(pesos: number[]): number[] {
  const ws = pesos.map((w) => (Number.isFinite(w) && w > 0 ? w : 0.3));
  const total = ws.reduce((a, b) => a + b, 0);
  return ws.map((w) => (total > 0 ? (w / total) * 100 : 0));
}
