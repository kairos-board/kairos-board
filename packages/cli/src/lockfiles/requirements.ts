// requirements.txt: solo las líneas que cumplen PEP 508 enteras (diseño h2 §1.3, B7–B10, L13).
// Cada paso es lineal: nada de cuantificadores anidados y las líneas largas se omiten.
import { dedupeSort, MAX_LINE, nombreValido, normalizePypiName, versionValida, type Dependency, type LockRead } from "./comun.js";

const NOMBRE_INICIAL = /^[A-Za-z0-9][A-Za-z0-9._-]*/;
const EXTRAS = /^[A-Za-z0-9._,\s-]*$/;
const CLAUSULA = /^(===|==|~=|!=|<=|>=|<|>)\s*([A-Za-z0-9.*+!_-]+)$/;
const ES_ALNUM = /^[A-Za-z0-9]$/;
const ESPACIO = /\s/;

export interface Requisito {
  name: string;
  version: string | null;
}

/** Validador del marcador de entorno: condiciones `atom op atom` unidas con and/or y paréntesis. */
function marcadorValido(m: string): boolean {
  let i = 0;
  let estado: 0 | 1 | 2 | 3 | 4 = 0; // 0 inicio, 1 tras el 1.er átomo, 2 tras el operador, 3 tras el 2.º átomo, 4 tras «not»
  let nivel = 0;
  while (i < m.length) {
    const c = m[i] as string;
    if (ESPACIO.test(c)) {
      i++;
      continue;
    }
    if (c === "(") {
      if (estado !== 0 && estado !== 2) return false;
      nivel++;
      i++;
      continue;
    }
    if (c === ")") {
      if (estado !== 3 || nivel === 0) return false;
      nivel--;
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      const fin = m.indexOf(c, i + 1);
      if (fin === -1) return false;
      if (estado === 0) estado = 1;
      else if (estado === 2) estado = 3;
      else return false;
      i = fin + 1;
      continue;
    }
    if (c === "<" || c === ">" || c === "=" || c === "!" || c === "~") {
      let j = i;
      while (j < m.length && "<>=!~".includes(m[j] as string)) j++;
      if (estado !== 1 || !["<", ">", "<=", ">=", "==", "!=", "~=", "==="].includes(m.slice(i, j))) return false;
      estado = 2;
      i = j;
      continue;
    }
    let j = i;
    while (j < m.length && /[A-Za-z0-9_.]/.test(m[j] as string)) j++;
    if (j === i) return false;
    const palabra = m.slice(i, j);
    i = j;
    if (palabra === "and" || palabra === "or") {
      if (estado !== 3) return false;
      estado = 0;
    } else if (palabra === "not") {
      if (estado !== 1) return false;
      estado = 4;
    } else if (palabra === "in") {
      if (estado !== 1 && estado !== 4) return false;
      estado = 2;
    } else if (estado === 0) estado = 1;
    else if (estado === 2) estado = 3;
    else return false;
  }
  return estado === 3 && nivel === 0;
}

/** Una línea de requisito (sin comentario). Devuelve null si no cumple PEP 508 entera. */
export function parseRequisito(linea: string): Requisito | null {
  const t = linea.trim();
  const n = NOMBRE_INICIAL.exec(t);
  if (n === null) return null;
  const nombre = n[0];
  // Un archivo de distribución («pkg.whl», «pkg.tar.gz», «pkg.zip») no es un nombre de paquete.
  if (/\.(whl|zip|tar\.gz)$/i.test(nombre)) return null;
  if (!ES_ALNUM.test(nombre[nombre.length - 1] as string)) return null;
  let resto = t.slice(nombre.length).trimStart();
  if (resto.startsWith("[")) {
    const fin = resto.indexOf("]");
    if (fin === -1 || !EXTRAS.test(resto.slice(1, fin))) return null;
    resto = resto.slice(fin + 1).trimStart();
  }
  let especificador = resto;
  const pc = resto.indexOf(";");
  if (pc !== -1) {
    especificador = resto.slice(0, pc);
    if (!marcadorValido(resto.slice(pc + 1))) return null;
  }
  especificador = especificador.trim();
  let version: string | null = null;
  if (especificador !== "") {
    for (const parte of especificador.split(",")) {
      const m = CLAUSULA.exec(parte.trim());
      if (m === null) return null;
      const op = m[1] as string;
      const v = m[2] as string;
      if ((op === "==" || op === "===") && version === null && !v.includes("*") && versionValida(v)) version = v;
    }
  }
  const name = normalizePypiName(nombre);
  return nombreValido(name) ? { name, version } : null;
}

export function readRequirements(text: string): LockRead {
  const lineas = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const deps: Dependency[] = [];
  let skipped = 0;
  for (let i = 0; i < lineas.length; i++) {
    const cruda = lineas[i] as string;
    if (cruda.length > MAX_LINE) {
      skipped++;
      continue;
    }
    let linea = cruda;
    const h = linea.search(/(^|\s)#/);
    if (h !== -1) linea = linea.slice(0, h);
    if (linea.trim() === "") continue;
    if (linea.trimEnd().endsWith("\\")) {
      // La línea y sus continuaciones cuentan como una sola omitida.
      skipped++;
      while (i + 1 < lineas.length && (lineas[i] as string).trimEnd().endsWith("\\")) i++;
      continue;
    }
    const r = linea.trimStart().startsWith("-") ? null : parseRequisito(linea);
    if (r === null) skipped++;
    else deps.push({ ecosystem: "PyPI", name: r.name, version: r.version, dev: false });
  }
  return { deps: dedupeSort(deps), skipped, sources: [], notes: [] };
}
