// pnpm-lock.yaml v9: lector mínimo de las dependencias directas (diseño h2 §1.3, B5, B1–B3).
// No es un parser de YAML: solo recorre `importers` por indentación. Un ancla o alias es formato no reconocido.
import { escalar, MAX_LINE, noReconocido, noSoportado, nombreValido, vacio, versionValida, dedupeSort, type Dependency, type LockRead } from "./comun.js";

const ARCHIVO = "pnpm-lock.yaml";
const SECCIONES: ReadonlyMap<string, boolean> = new Map([
  ["dependencies", false],
  ["optionalDependencies", false],
  ["devDependencies", true],
]);

interface Entrada {
  indent: number;
  key: string;
  value: string;
}

/** `clave: valor` con la clave opcionalmente entre comillas. Devuelve null si la línea no tiene esa forma. */
function clave(t: string): { key: string; value: string } | null {
  let key: string;
  let resto: string;
  const c = t[0];
  if (c === "'" || c === '"') {
    const fin = t.indexOf(c, 1);
    if (fin === -1) return null;
    key = t.slice(1, fin);
    resto = t.slice(fin + 1);
    if (!resto.startsWith(":")) return null;
    resto = resto.slice(1);
  } else {
    let i = t.indexOf(":");
    while (i !== -1 && i + 1 < t.length && t[i + 1] !== " " && t[i + 1] !== "\t") i = t.indexOf(":", i + 1);
    if (i === -1) return null;
    key = t.slice(0, i);
    resto = t.slice(i + 1);
  }
  return { key, value: resto.trim() };
}

export function readPnpmLock(text: string): LockRead {
  const todas = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  // Un lock de varios documentos YAML («---») trae `importers:` en el último que lo tiene; el primero puede ser solo configDependencies.
  const docs: string[][] = [[]];
  for (const l of todas) {
    if (/^---\s*$/.test(l)) docs.push([]);
    else (docs[docs.length - 1] as string[]).push(l);
  }
  const conImporters = docs.filter((d) => d.some((l) => /^importers:\s*(#.*)?$/.test(l)));
  const lineas = conImporters.length > 0 ? (conImporters[conImporters.length - 1] as string[]) : (docs[docs.length - 1] as string[]);
  let version: string | null = null;
  let desde = -1;
  for (const doc of [lineas, ...docs]) {
    if (version !== null) break;
    for (const l of doc) {
      if (l.length <= MAX_LINE && l.startsWith("lockfileVersion:")) {
        version = escalar(l.slice("lockfileVersion:".length));
        break;
      }
    }
  }
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i] as string;
    if (l.length > MAX_LINE) continue;
    if (/^importers:\s*(#.*)?$/.test(l)) {
      desde = i + 1;
      break;
    }
  }
  if (version === null || !/^\d+(\.\d+)?$/.test(version)) return vacio([noReconocido(ARCHIVO)]);
  if (Number(version.split(".")[0]) < 9) return vacio([noSoportado(ARCHIVO)]);
  if (desde === -1) return vacio([noReconocido(ARCHIVO)]);

  const pila: Entrada[] = [];
  const paquetes: { name: string; dev: boolean; version: string | null }[] = [];
  let actual: { name: string; dev: boolean; version: string | null } | null = null;
  for (let i = desde; i < lineas.length; i++) {
    const l = lineas[i] as string;
    if (l.length > MAX_LINE) continue;
    const t = l.trim();
    if (t === "" || t.startsWith("#")) continue;
    const indent = l.length - l.trimStart().length;
    if (indent === 0) break; // terminó `importers`
    if (t.startsWith("&") || t.startsWith("*") || t.startsWith("<<") || t.startsWith("- &") || t.startsWith("- *")) {
      return vacio([noReconocido(ARCHIVO)]);
    }
    const kv = clave(t);
    if (kv === null) continue;
    if (kv.value.startsWith("&") || kv.value.startsWith("*")) return vacio([noReconocido(ARCHIVO)]);
    while (pila.length > 0 && (pila[pila.length - 1] as Entrada).indent >= indent) pila.pop();
    pila.push({ indent, key: kv.key, value: kv.value });
    // Niveles: 1 importer, 2 sección, 3 paquete, 4 campo.
    if (pila.length === 3) {
      const dev = SECCIONES.get((pila[1] as Entrada).key);
      actual = dev === undefined ? null : { name: kv.key, dev, version: null };
      if (actual !== null) paquetes.push(actual);
    } else if (pila.length === 4 && actual !== null && kv.key === "version") {
      actual.version = escalar(kv.value);
    }
  }

  let skipped = 0;
  const deps: Dependency[] = [];
  for (const p of paquetes) {
    // «1.2.3(react@19.0.0)» → «1.2.3». link:, file: y los alias «nombre@versión» no pasan el patrón del schema.
    const v = p.version === null ? "" : (p.version.split("(")[0] as string);
    if (!nombreValido(p.name) || !versionValida(v)) skipped++;
    else deps.push({ ecosystem: "npm", name: p.name, version: v, dev: p.dev });
  }
  return { deps: dedupeSort(deps), skipped, sources: [], notes: [] };
}
