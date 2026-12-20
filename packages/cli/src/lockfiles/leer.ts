// Lectura de lockfiles desde el disco: la única parte con E/S (diseño h2 §1.3, M1, §9.4).
// Solo la raíz, sin recorrer subcarpetas. `lstat` antes de leer: solo archivos regulares, sin symlinks, con tope.
import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Deps } from "../deps.js";
import {
  demasiadoGrande,
  MAX_FILE_BYTES,
  mergeDeps,
  noReconocido,
  noSoportado,
  type LockRead,
} from "./comun.js";
import { readPackageLock } from "./package-lock.js";
import { readPnpmLock } from "./pnpm.js";
import { readPoetry } from "./poetry.js";
import { readRequirements } from "./requirements.js";

type Lectura = { kind: "ausente" } | { kind: "texto"; texto: string } | { kind: "nota"; nota: string };

async function leerSeguro(root: string, archivo: string): Promise<Lectura> {
  const ruta = join(root, archivo);
  try {
    const st = await lstat(ruta);
    if (!st.isFile()) return { kind: "nota", nota: noReconocido(archivo) };
    if (st.size > MAX_FILE_BYTES) return { kind: "nota", nota: demasiadoGrande(archivo) };
    const bytes = await readFile(ruta);
    if (bytes.length > MAX_FILE_BYTES) return { kind: "nota", nota: demasiadoGrande(archivo) };
    return { kind: "texto", texto: bytes.toString("utf8") };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { kind: "ausente" };
    return { kind: "nota", nota: noReconocido(archivo) };
  }
}

async function existe(root: string, archivo: string): Promise<boolean> {
  try {
    await lstat(join(root, archivo));
    return true;
  } catch {
    return false;
  }
}

interface Fuente {
  archivo: string;
  leer(texto: string, root: string): Promise<LockRead> | LockRead;
}

const NPM: Fuente[] = [
  { archivo: "pnpm-lock.yaml", leer: readPnpmLock },
  { archivo: "package-lock.json", leer: readPackageLock },
];
const PYPI: Fuente[] = [
  {
    archivo: "poetry.lock",
    leer: async (texto, root) => {
      const py = await leerSeguro(root, "pyproject.toml");
      return readPoetry(texto, py.kind === "texto" ? py.texto : null);
    },
  },
  { archivo: "requirements.txt", leer: readRequirements },
];

/** Primera fuente legible del ecosistema; las ilegibles o rotas avisan y se pasa a la siguiente. */
async function porEcosistema(root: string, fuentes: Fuente[]): Promise<LockRead> {
  const notes: string[] = [];
  for (const f of fuentes) {
    const l = await leerSeguro(root, f.archivo);
    if (l.kind === "ausente") continue;
    if (l.kind === "nota") {
      notes.push(l.nota);
      continue;
    }
    const r = await f.leer(l.texto, root);
    if (r.notes.length > 0) {
      notes.push(...r.notes);
      continue;
    }
    return { ...r, sources: [f.archivo], notes };
  }
  return { deps: [], skipped: 0, sources: [], notes };
}

/** Lee las dependencias directas de los lockfiles de la raíz. No lanza: una falla de lectura es un aviso. */
export async function collectDependencies(root: string, _deps: Deps): Promise<LockRead & { truncatedFrom?: number }> {
  const npm = await porEcosistema(root, NPM);
  const pypi = await porEcosistema(root, PYPI);
  const extra: string[] = [];
  const sinSoporte: [LockRead, string[]][] = [
    [npm, ["yarn.lock", "bun.lockb"]],
    [pypi, ["uv.lock", "Pipfile.lock"]],
  ];
  for (const [lectura, archivos] of sinSoporte) {
    if (lectura.sources.length > 0) continue;
    for (const a of archivos) if (await existe(root, a)) extra.push(noSoportado(a));
  }
  return mergeDeps([npm, pypi, { deps: [], skipped: 0, sources: [], notes: extra }]);
}
