// Piezas comunes de los lectores de lockfiles del radar (diseño h2 §1.3 y §1.4). Todo puro.
export type Ecosystem = "npm" | "PyPI";

export interface Dependency {
  ecosystem: Ecosystem;
  name: string;
  version: string | null;
  dev: boolean;
}

export interface LockRead {
  deps: Dependency[];
  /** Dependencias que no se envían por ser locales, de git o sin versión válida. */
  skipped: number;
  /** Archivos de los que salieron las dependencias. */
  sources: string[];
  /** Avisos sin prefijo; nunca copian texto del archivo, solo su nombre fijo. */
  notes: string[];
}

export const MAX_ITEMS = 500;
export const MAX_BYTES = 64 * 1024;
/** Las líneas más largas se omiten: ningún lockfile real las tiene y acotan el costo de cualquier expresión. */
export const MAX_LINE = 8 * 1024;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

// Los mismos patrones que spec/snapshot-v1.schema.json (`dependencies`).
const NOMBRE_RE = /^[@A-Za-z0-9][A-Za-z0-9._~/-]*$/;
const VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z.+_!-]*$/;

export const nombreValido = (n: string): boolean => n.length >= 1 && n.length <= 214 && NOMBRE_RE.test(n);
export const versionValida = (v: string): boolean => v.length >= 1 && v.length <= 100 && VERSION_RE.test(v);

export const noReconocido = (archivo: string): string =>
  `no se pudo leer ${archivo} (formato no reconocido); se omiten sus dependencias.`;
export const noSoportado = (archivo: string): string =>
  `${archivo} no está soportado todavía para el radar; se omiten sus dependencias.`;
export const demasiadoGrande = (archivo: string): string => `${archivo} pesa más de 20 MiB; se omiten sus dependencias.`;

export const vacio = (notes: string[] = []): LockRead => ({ deps: [], skipped: 0, sources: [], notes });

/** PEP 503: minúsculas y cada tramo de «-», «_» o «.» pasa a un solo «-». */
export function normalizePypiName(name: string): string {
  return name.toLowerCase().replace(/[-_.]+/g, "-");
}

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function ordenar(a: Dependency, b: Dependency): number {
  if (a.dev !== b.dev) return a.dev ? 1 : -1;
  return (
    cmp(a.ecosystem, b.ecosystem) ||
    cmp(a.name, b.name) ||
    (a.version === b.version ? 0 : a.version === null ? 1 : b.version === null ? -1 : cmp(a.version, b.version))
  );
}

/** Quita repetidas por (ecosistema, nombre, versión) —si hay dev y no dev, queda dev: false— y ordena. */
export function dedupeSort(deps: Dependency[]): Dependency[] {
  const mapa = new Map<string, Dependency>();
  for (const d of deps) {
    const clave = JSON.stringify([d.ecosystem, d.name, d.version]);
    const previa = mapa.get(clave);
    if (previa === undefined) mapa.set(clave, { ...d });
    else if (!d.dev) previa.dev = false;
  }
  return [...mapa.values()].sort(ordenar);
}

/** Une lecturas: deduplica, ordena y trunca a `max` (primero las de producción). */
export function mergeDeps(
  reads: LockRead[],
  max: { items: number; bytes: number } = { items: MAX_ITEMS, bytes: MAX_BYTES },
): LockRead & { truncatedFrom?: number } {
  const todas = dedupeSort(reads.flatMap((r) => r.deps));
  const salida: Dependency[] = [];
  let bytes = 2; // «[]»
  for (const d of todas) {
    if (salida.length >= max.items) break;
    const nuevo = bytes + Buffer.byteLength(JSON.stringify(d)) + (salida.length > 0 ? 1 : 0);
    if (nuevo > max.bytes) break;
    bytes = nuevo;
    salida.push(d);
  }
  return {
    deps: salida,
    skipped: reads.reduce((s, r) => s + r.skipped, 0),
    sources: reads.flatMap((r) => r.sources),
    notes: reads.flatMap((r) => r.notes),
    ...(salida.length < todas.length ? { truncatedFrom: todas.length } : {}),
  };
}

/** Quita comillas simples o dobles de un escalar YAML/TOML simple y los comentarios finales. */
export function escalar(raw: string): string {
  let v = raw.trim();
  const c = v[0];
  if ((c === "'" || c === '"') && v.length > 1) {
    const fin = v.indexOf(c, 1);
    return fin === -1 ? v.slice(1) : v.slice(1, fin);
  }
  const h = v.search(/\s#/);
  if (h !== -1) v = v.slice(0, h);
  return v.trim();
}
