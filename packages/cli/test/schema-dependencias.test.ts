// Schema del snapshot con `dependencies` (diseño h2-diseno.md §1.1; E1–E6).
// Fallan hasta que el desarrollador aplique el cambio de contrato en spec/snapshot-v1.schema.json.
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { RUTA_SCHEMA, leerEjemplo, validarConSchema } from "./ayuda.js";

const dep = (extra: Record<string, unknown> = {}) => ({ ecosystem: "npm", name: "react", version: "19.0.0", dev: false, ...extra });
const conDeps = async (dependencies: unknown) => ({ ...(await leerEjemplo("snapshot-summary.json")), dependencies });

describe("schema: dependencies opcional (§1.1)", () => {
  it("E1: dependencies válido (npm y PyPI, versión null, nombre con scope)", async () => {
    const r = await validarConSchema(
      await conDeps([dep(), dep({ name: "@escopo/paquete", dev: true }), { ecosystem: "PyPI", name: "django", version: null, dev: false }]),
    );
    expect(r.errores).toBeNull();
    expect(r.ok).toBe(true);
  });

  it("E1: arreglo vacío válido", async () => {
    expect((await validarConSchema(await conDeps([]))).ok).toBe(true);
  });

  it("E2: un snapshot sin el campo sigue siendo válido", async () => {
    expect((await validarConSchema(await leerEjemplo("snapshot-summary.json"))).ok).toBe(true);
    expect((await validarConSchema(await leerEjemplo("snapshot-full.json"))).ok).toBe(true);
  });

  it("E3: clave extra en un ítem → inválido", async () => {
    expect((await validarConSchema(await conDeps([dep()]))).ok).toBe(true);
    expect((await validarConSchema(await conDeps([dep({ path: "../x" })]))).ok).toBe(false);
  });

  it("E4: versión con referencia local, git o URL → inválida", async () => {
    expect((await validarConSchema(await conDeps([dep()]))).ok).toBe(true);
    for (const v of ["link:../x", "file:../x", "workspace:*", "git+https://x.invalid/a.git", "github:u/r", "npm:b@1.0.0", "https://x.invalid/a", ""]) {
      expect((await validarConSchema(await conDeps([dep({ version: v })]))).ok, v).toBe(false);
    }
  });

  it("E4: nombres que son rutas o están vacíos → inválidos", async () => {
    expect((await validarConSchema(await conDeps([dep()]))).ok).toBe(true);
    for (const n of ["../x", "/etc/passwd", "", "_oculto", "con espacio", "a".repeat(215)]) {
      expect((await validarConSchema(await conDeps([dep({ name: n })]))).ok, n).toBe(false);
    }
  });

  it("E5: 500 ítems válido; 501 inválido", async () => {
    const hacer = (n: number) => Array.from({ length: n }, (_, i) => dep({ name: `p${i}` }));
    expect((await validarConSchema(await conDeps(hacer(500)))).ok).toBe(true);
    expect((await validarConSchema(await conDeps(hacer(501)))).ok).toBe(false);
  });

  it("E6: ecosystem fuera de {npm, PyPI} → inválido", async () => {
    expect((await validarConSchema(await conDeps([dep()]))).ok).toBe(true);
    for (const e of ["Go", "pypi", "NPM", ""]) expect((await validarConSchema(await conDeps([dep({ ecosystem: e })]))).ok, e).toBe(false);
  });

  it("falta de campos requeridos o tipos erróneos → inválido", async () => {
    expect((await validarConSchema(await conDeps([dep()]))).ok).toBe(true);
    for (const k of ["ecosystem", "name", "version", "dev"]) {
      const d: Record<string, unknown> = dep();
      delete d[k];
      expect((await validarConSchema(await conDeps([d]))).ok, k).toBe(false);
    }
    expect((await validarConSchema(await conDeps([dep({ dev: "no" })]))).ok).toBe(false);
    expect((await validarConSchema(await conDeps({}))).ok).toBe(false);
  });

  it("la descripción raíz declara que se pueden agregar propiedades opcionales dentro de v1", async () => {
    const schema = JSON.parse(await readFile(RUTA_SCHEMA, "utf8"));
    expect(schema.description).toContain("Optional properties may be added within v1 without changing `schema`.");
  });
});
