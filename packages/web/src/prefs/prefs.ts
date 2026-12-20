// Preferencias y copia sin red en localStorage, versionadas (h1-web.md §4.5, §4.6; B3, B4).
import { isBoard } from "../api/cliente";
import type { Board } from "../api/tipos";
import { esColorIndice, type ColorIndice } from "../logica/colores";

export type { ColorIndice } from "../logica/colores";

export interface Prefs {
  v: 1;
  /** (B3) Dueño de estas preferencias: board.user.login al guardarlas. */
  login: string;
  nombre?: string;
  colores?: Record<string, ColorIndice>;
  /** Claves de notas de quietud descartadas; máximo 20 (FIFO). */
  notasVistas?: string[];
  tema?: "cuaderno";
  /** Frase del día; si falta, está encendida. */
  frase?: boolean;
}

export const CLAVE_PREFS = "kairos.prefs.v1";
export const CLAVE_COPIA = "kairos.copia.v1";
export const CLAVE_TEMA = "kairos.tema.v1";
const MAX_NOTAS = 20;
const MAX_NOMBRE = 40;
const COPIA_MAX_MS = 30 * 86_400_000;

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function leerJson(s: Storage, clave: string): unknown {
  try {
    const crudo = s.getItem(clave);
    return crudo === null ? null : (JSON.parse(crudo) as unknown);
  } catch {
    return null;
  }
}

/** Nombre del saludo: recortado, de 1 a 40 puntos de código. Vacío o con caracteres de control → null (se usa el login). */
export function normalizarNombre(raw: string): string | null {
  if (typeof raw !== "string" || /\p{Cc}/u.test(raw)) return null;
  const limpio = raw.trim();
  if (limpio === "") return null;
  return [...limpio].slice(0, MAX_NOMBRE).join("").trimEnd();
}

/** JSON inválido, otra versión o login distinto → {v:1, login}. De lo guardado se conservan solo los campos válidos. */
export function leerPrefs(s: Storage, login: string): Prefs {
  const base: Prefs = { v: 1, login };
  const x = leerJson(s, CLAVE_PREFS);
  if (!esObjeto(x) || x.v !== 1 || x.login !== login) return base;
  const p: Prefs = { ...base };
  if (typeof x.nombre === "string") {
    const n = normalizarNombre(x.nombre);
    if (n !== null) p.nombre = n;
  }
  if (esObjeto(x.colores)) {
    const colores: Record<string, ColorIndice> = {};
    for (const [id, c] of Object.entries(x.colores)) if (esColorIndice(c)) colores[id] = c;
    p.colores = colores;
  }
  if (Array.isArray(x.notasVistas)) {
    p.notasVistas = x.notasVistas.filter((k): k is string => typeof k === "string").slice(-MAX_NOTAS);
  }
  if (x.tema === "cuaderno") p.tema = "cuaderno";
  if (typeof x.frase === "boolean") p.frase = x.frase;
  return p;
}

/** Si se acaba la cuota, no guarda y no avisa. */
export function guardarPrefs(s: Storage, p: Prefs): void {
  try {
    s.setItem(CLAVE_PREFS, JSON.stringify(p));
  } catch {
    // cuota agotada o almacenamiento bloqueado
  }
}

/** El tema es global (no depende del login). En H1 solo existe Cuaderno. */
export function leerTema(s: Storage): "cuaderno" {
  try {
    s.getItem(CLAVE_TEMA);
  } catch {
    // sin almacenamiento
  }
  return "cuaderno";
}

/** (B4) Copia sin red con caducidad: si no es válida, la borra y devuelve null. */
export function leerCopia(s: Storage, ahora: Date): { board: Board; guardadaEn: string } | null {
  let crudo: string | null;
  try {
    crudo = s.getItem(CLAVE_COPIA);
  } catch {
    return null;
  }
  if (crudo === null) return null;
  const descartar = () => {
    try {
      s.removeItem(CLAVE_COPIA);
    } catch {
      // nada que hacer
    }
    return null;
  };
  let x: unknown;
  try {
    x = JSON.parse(crudo);
  } catch {
    return descartar();
  }
  if (!esObjeto(x) || x.v !== 1 || typeof x.guardadaEn !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(x.guardadaEn)) return descartar();
  const t = Date.parse(x.guardadaEn);
  if (!Number.isFinite(t) || t > ahora.getTime() || ahora.getTime() - t > COPIA_MAX_MS) return descartar();
  if (!isBoard(x.board)) return descartar();
  return { board: x.board, guardadaEn: x.guardadaEn };
}

/** Guarda la copia del board; si no cabe, no guarda nada. */
export function guardarCopia(s: Storage, board: Board, ahora: Date): void {
  try {
    s.setItem(CLAVE_COPIA, JSON.stringify({ v: 1, guardadaEn: ahora.toISOString(), board }));
  } catch {
    try {
      s.removeItem(CLAVE_COPIA);
    } catch {
      // nada que hacer
    }
  }
}
