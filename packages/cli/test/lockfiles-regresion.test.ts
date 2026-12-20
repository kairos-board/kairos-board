// Regresiones de la revisión de los lectores de lockfiles (poetry, pnpm multi-documento, requirements). Fixtures inventados.
import { describe, expect, it } from "vitest";
import { readPnpmLock, readPoetry, readRequirements } from "../src/lockfiles/index.js";

const LOCK_POETRY = ["requests", "django"].map((n) => `[[package]]\nname = "${n}"\nversion = "1.0.0"\n`).join("\n") + "\n[metadata]\nlock-version = \"2.0\"\n";

describe("regresiones de lectores", () => {
  it("poetry: un extra con «]» no cierra la lista de [project].dependencies", () => {
    const py = '[project]\nname = "x"\ndependencies = [\n  "requests[socks]>=2",\n  "django>=5",\n]\n';
    expect(readPoetry(LOCK_POETRY, py).deps.map((d) => d.name)).toEqual(["django", "requests"]);
  });

  it("pnpm: lock de dos documentos usa el que tiene importers", () => {
    const yaml = [
      "lockfileVersion: '9.0'", "", "configDependencies:", "  ejemplo: 1.0.0", "", "---", "",
      "lockfileVersion: '9.0'", "", "importers:", "", "  .:", "    dependencies:", "      react:", "        specifier: ^19.0.0", "        version: 19.0.0", "",
    ].join("\n");
    expect(readPnpmLock(yaml).deps.map((d) => d.name)).toEqual(["react"]);
  });

  it("pnpm: sin ningún importers legible avisa", () => {
    const r = readPnpmLock("lockfileVersion: '9.0'\n\n---\n\nlockfileVersion: '9.0'\n");
    expect(r.deps).toEqual([]);
    expect(r.notes).toHaveLength(1);
  });

  it.each(["paquete.whl", "paquete.tar.gz", "paquete.zip", "paquete-1.0.whl==1.0"])("requirements: «%s» se omite y cuenta", (l) => {
    const r = readRequirements(l + "\n");
    expect(r.deps).toEqual([]);
    expect(r.skipped).toBe(1);
  });
});
