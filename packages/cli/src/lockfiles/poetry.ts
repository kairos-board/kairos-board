// poetry.lock + pyproject.toml: dependencias directas de pyproject y versiones del lock (diseño h2 §1.3, L8–L10).
// Lector de subconjunto de TOML por líneas: tablas, `clave = valor` y la lista `[project].dependencies`.
import {
  dedupeSort,
  escalar,
  MAX_LINE,
  nombreValido,
  noReconocido,
  normalizePypiName,
  vacio,
  versionValida,
  type Dependency,
  type LockRead,
} from "./comun.js";
import { parseRequisito } from "./requirements.js";

const ARCHIVO = "poetry.lock";
const FUENTES_LOCALES = new Set(["git", "directory", "file", "url"]);
const CLAVE_RE = /^(?:"([^"]*)"|([A-Za-z0-9._-]+))\s*=\s*(.*)$/;
const TABLA_RE = /^\[\s*([^\]]*?)\s*\]\s*(?:#.*)?$/;

interface Lineas {
  tabla: string;
  linea: string;
  esArreglo: boolean;
}

/** Recorre el TOML: devuelve cada línea útil con su tabla actual (`[[x]]` se marca como arreglo de tablas). */
function* recorrer(text: string): Generator<Lineas> {
  let tabla = "";
  for (const cruda of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (cruda.length > MAX_LINE) continue;
    const t = cruda.trim();
    if (t === "" || t.startsWith("#")) continue;
    if (t.startsWith("[[")) {
      const fin = t.indexOf("]]");
      tabla = fin === -1 ? "?" : t.slice(2, fin).trim();
      yield { tabla, linea: "", esArreglo: true };
    } else if (t.startsWith("[")) {
      const m = TABLA_RE.exec(t);
      tabla = m === null ? "?" : (m[1] as string);
      yield { tabla, linea: "", esArreglo: false };
    } else yield { tabla, linea: t, esArreglo: false };
  }
}

interface Directa {
  name: string;
  dev: boolean;
}

/** Nombres directos de pyproject.toml. */
function leerPyproject(text: string): { directas: Directa[]; invalidas: number } {
  const directas: Directa[] = [];
  let invalidas = 0;
  let enLista = false;
  for (const { tabla, linea } of recorrer(text)) {
    if (linea === "") {
      enLista = false;
      // `[tool.poetry.dependencies.foo]`: el nombre va en el encabezado.
      const m = /^tool\.poetry\.(?:dependencies|dev-dependencies|group\.[^.]+\.dependencies)\.([A-Za-z0-9._-]+)$/.exec(tabla);
      if (m !== null) directas.push({ name: m[1] as string, dev: !/^tool\.poetry\.dependencies\./.test(tabla) });
      continue;
    }
    if (tabla === "project") {
      if (!enLista) {
        const k = CLAVE_RE.exec(linea);
        if (k === null || (k[1] ?? k[2]) !== "dependencies" || !(k[3] as string).startsWith("[")) continue;
        enLista = true;
        enLinea(k[3] as string);
      } else enLinea(linea);
      continue;
    }
    const grupo = /^tool\.poetry\.group\.([^.]+)\.dependencies$/.exec(tabla);
    const dev =
      tabla === "tool.poetry.dependencies" ? false : tabla === "tool.poetry.dev-dependencies" ? true : grupo !== null ? grupo[1] !== "main" : null;
    if (dev === null) continue;
    const k = CLAVE_RE.exec(linea);
    const nombre = k === null ? null : (k[1] ?? k[2] ?? null);
    if (nombre !== null && normalizePypiName(nombre) !== "python") directas.push({ name: nombre, dev });
  }
  return { directas, invalidas };

  /** Cada cadena entre comillas de la línea es un requisito PEP 508; `]` cierra la lista. */
  function enLinea(l: string): void {
    for (const m of l.matchAll(/"([^"]*)"|'([^']*)'/g)) {
      const r = parseRequisito((m[1] ?? m[2]) as string);
      if (r === null) invalidas++;
      else directas.push({ name: r.name, dev: false });
    }
    // El «]» que cierra la lista es el que está fuera de las comillas (los extras también llevan uno).
    if (l.replace(/"[^"]*"|'[^']*'/g, "").includes("]")) enLista = false;
  }
}

interface PaqueteLock {
  version: string;
  local: boolean;
}

function leerLock(text: string): Map<string, PaqueteLock> | null {
  const paquetes = new Map<string, PaqueteLock>();
  let reconocido = false;
  let nombre: string | null = null;
  let version: string | null = null;
  let local = false;
  const cerrar = () => {
    if (nombre !== null && version !== null && !paquetes.has(nombre)) paquetes.set(nombre, { version, local });
    nombre = null;
    version = null;
    local = false;
  };
  for (const { tabla, linea, esArreglo } of recorrer(text)) {
    if (linea === "") {
      if (esArreglo) {
        cerrar();
        if (tabla === "package") reconocido = true;
      } else if (tabla === "metadata") reconocido = true;
      continue;
    }
    const k = CLAVE_RE.exec(linea);
    if (k === null) continue;
    const clave = k[1] ?? k[2];
    if (tabla === "package") {
      if (clave === "name") nombre = normalizePypiName(escalar(k[3] as string));
      else if (clave === "version") version = escalar(k[3] as string);
    } else if (tabla === "package.source" && clave === "type" && FUENTES_LOCALES.has(escalar(k[3] as string))) local = true;
  }
  cerrar();
  return reconocido ? paquetes : null;
}

export function readPoetry(lockText: string, pyprojectText: string | null): LockRead {
  const lock = leerLock(lockText);
  if (lock === null) return vacio([noReconocido(ARCHIVO)]);
  if (pyprojectText === null) return vacio();
  const { directas, invalidas } = leerPyproject(pyprojectText);
  let skipped = invalidas;
  const deps: Dependency[] = [];
  for (const d of directas) {
    const name = normalizePypiName(d.name);
    const p = lock.get(name);
    if (p === undefined || p.local || !nombreValido(name) || !versionValida(p.version)) skipped++;
    else deps.push({ ecosystem: "PyPI", name, version: p.version, dev: d.dev });
  }
  return { deps: dedupeSort(deps), skipped, sources: [], notes: [] };
}
