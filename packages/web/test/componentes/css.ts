// Hojas de estilo de src/ como texto, para las pruebas de componentes que revisan el CSS de las clases que pinta
// un componente. Vitest vacía los .css importados (también con ?raw), así que se leen del disco con node:fs,
// obtenido con process.getBuiltinModule para no exigir los tipos de Node en el tsconfig de componentes.
// En happy-dom, import.meta.url no es file://, así que la ruta sale del directorio de trabajo (el paquete web
// con `pnpm test`; la raíz del repo si se corre desde ahí).
interface FsMinimo {
  readdirSync(p: string, o: { recursive: true }): string[];
  readFileSync(p: string, e: "utf8"): string;
  existsSync(p: string): boolean;
}

const proceso = (globalThis as unknown as { process: { getBuiltinModule(n: string): unknown; cwd(): string } }).process;
const fs = proceso.getBuiltinModule("node:fs") as FsMinimo;
const base = proceso.cwd().split("\\").join("/");
const SRC = fs.existsSync(`${base}/packages/web/src`) ? `${base}/packages/web/src` : `${base}/src`;

export function textosCss(): string[] {
  return fs
    .readdirSync(SRC, { recursive: true })
    .map((r) => String(r).split("\\").join("/"))
    .filter((r) => r.endsWith(".css"))
    .sort()
    .map((r) => fs.readFileSync(`${SRC}/${r}`, "utf8"));
}
