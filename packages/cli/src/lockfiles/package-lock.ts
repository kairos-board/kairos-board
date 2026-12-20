// package-lock.json v2/v3: dependencias directas de `packages[""]` (diseño h2 §1.3, M2, B3–B5).
import { dedupeSort, nombreValido, noReconocido, noSoportado, vacio, versionValida, type Dependency, type LockRead } from "./comun.js";

const ARCHIVO = "package-lock.json";
const SECCIONES: readonly (readonly [string, boolean])[] = [
  ["dependencies", false],
  ["optionalDependencies", false],
  ["devDependencies", true],
];
const PREFIJOS_LOCALES = ["npm:", "file:", "link:", "workspace:", "git", "github:", "http"];
const REGISTRO = "https://registry.npmjs.org/";
const ORG_REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const propio = (o: Record<string, unknown>, k: string): unknown => (Object.hasOwn(o, k) ? o[k] : undefined);

export function readPackageLock(text: string): LockRead {
  let dato: unknown;
  try {
    dato = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return vacio([noReconocido(ARCHIVO)]);
  }
  if (!esObjeto(dato)) return vacio([noReconocido(ARCHIVO)]);
  const lv = propio(dato, "lockfileVersion");
  if (typeof lv === "number" && lv < 2) return vacio([noSoportado(ARCHIVO)]);
  const paquetes = propio(dato, "packages");
  if (typeof lv !== "number" || !esObjeto(paquetes)) return vacio([noReconocido(ARCHIVO)]);
  const raiz = propio(paquetes, "");
  if (!esObjeto(raiz)) return vacio([noReconocido(ARCHIVO)]);

  let skipped = 0;
  const deps: Dependency[] = [];
  for (const [seccion, dev] of SECCIONES) {
    const lista = propio(raiz, seccion);
    if (!esObjeto(lista)) continue;
    for (const [name, spec] of Object.entries(lista)) {
      const entrada = propio(paquetes, `node_modules/${name}`);
      const version = esObjeto(entrada) ? propio(entrada, "version") : undefined;
      const resolved = esObjeto(entrada) ? propio(entrada, "resolved") : undefined;
      const otroNombre = esObjeto(entrada) ? propio(entrada, "name") : undefined;
      const local =
        typeof spec !== "string" ||
        PREFIJOS_LOCALES.some((p) => spec.startsWith(p)) ||
        ORG_REPO.test(spec) ||
        !esObjeto(entrada) ||
        propio(entrada, "link") === true ||
        (otroNombre !== undefined && otroNombre !== name) ||
        (typeof resolved === "string" && resolved !== "" && !resolved.startsWith(REGISTRO)) ||
        typeof version !== "string" ||
        !nombreValido(name) ||
        !versionValida(version);
      if (local) skipped++;
      else deps.push({ ecosystem: "npm", name, version, dev });
    }
  }
  return { deps: dedupeSort(deps), skipped, sources: [], notes: [] };
}
