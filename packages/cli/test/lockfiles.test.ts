// Lectores de lockfiles del radar (diseño h2-diseno.md §1.3, §1.4, §3 casos B1–B15 y §4 L1–L20; S7–S9 de §8).
// Los esperados se calcularon a mano desde el diseño y los fixtures de ./fixtures/lockfiles (todos inventados).
import { execFileSync } from "node:child_process";
import { readFile, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { Deps } from "../src/main.js";
import { AHORA, carpetaTemporal, escribir, gitFalso, limpiarTemporales } from "./ayuda.js";

afterEach(limpiarTemporales);

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "lockfiles");
const fx = (n: string) => readFile(join(FIXTURES, n), "utf8");
// El módulo aún no existe (H2): se importa dentro de cada prueba para que falle por ausencia, no por sintaxis.
const lock = () => import("../src/lockfiles/index.js");

const dep = (ecosystem: "npm" | "PyPI", name: string, version: string | null, dev = false) => ({ ecosystem, name, version, dev });
const NO_RECONOCIDO = (a: string) => `no se pudo leer ${a} (formato no reconocido); se omiten sus dependencias.`;
const NO_SOPORTADO = (a: string) => `${a} no está soportado todavía para el radar; se omiten sus dependencias.`;
const hayNota = (notes: string[], texto: string) => notes.some((n) => n.includes(texto));

const depsFalsas = (cwd: string): Deps => ({ cwd, now: () => AHORA, stdout: () => {}, stderr: () => {}, git: gitFalso().run, env: {} });

describe("pnpm-lock.yaml v9 (L1–L4, B1–B3)", () => {
  it("L1: lee importers de raíz y de workspace, dev y optional; quita el sufijo de peers; omite link/alias/workspace", async () => {
    const { readPnpmLock } = await lock();
    const r = readPnpmLock(await fx("pnpm-9.yaml"));
    // Sin dev: @escopo/paquete, fsevents (optional), react, react-dom (19.0.0(react@19.0.0) → 19.0.0), zod (workspace).
    // react aparece también como dev en packages/web: queda dev:false (B15). Con dev: typescript, vitest (2.1.4(@types/node…) → 2.1.4).
    expect(r.deps).toEqual([
      dep("npm", "@escopo/paquete", "1.2.3"),
      dep("npm", "fsevents", "2.3.3"),
      dep("npm", "react", "19.0.0"),
      dep("npm", "react-dom", "19.0.0"),
      dep("npm", "zod", "3.23.8"),
      dep("npm", "typescript", "5.6.3", true),
      dep("npm", "vitest", "2.1.4", true),
    ]);
    // Omitidas: biblioteca-local (link:), con-alias (barra@1.0.0), del-workspace (link:packages/a).
    expect(r.skipped).toBe(3);
  });

  it("L2/B2/B3: ni la ruta del link ni el alias aparecen en ninguna salida", async () => {
    const { readPnpmLock } = await lock();
    const r = readPnpmLock(await fx("pnpm-9.yaml"));
    const todo = JSON.stringify(r);
    for (const prohibido of ["biblioteca", "barra", "packages/a", "link:", "workspace"]) expect(todo).not.toContain(prohibido);
  });

  it("L3: pnpm < 9 → sin dependencias y aviso de no soportado (B5)", async () => {
    const { readPnpmLock } = await lock();
    const r = readPnpmLock(await fx("pnpm-6.yaml"));
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, NO_SOPORTADO("pnpm-lock.yaml"))).toBe(true);
  });

  it("L4: la salida con CRLF es idéntica a la de LF", async () => {
    const { readPnpmLock } = await lock();
    const t = await fx("pnpm-9.yaml");
    expect(readPnpmLock(t.replace(/\n/g, "\r\n")).deps).toEqual(readPnpmLock(t).deps);
  });

  it("L19: un ancla o alias YAML en importers → formato no reconocido, sin dependencias", async () => {
    const { readPnpmLock } = await lock();
    const r = readPnpmLock(await fx("pnpm-ancla.yaml"));
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, NO_RECONOCIDO("pnpm-lock.yaml"))).toBe(true);
  });

  it("un «*» dentro de un valor (workspace:*) no es un alias YAML: el fixture se lee", async () => {
    const { readPnpmLock } = await lock();
    expect(readPnpmLock(await fx("pnpm-9.yaml")).deps.length).toBe(7);
  });

  it.each([
    ["vacío", ""],
    ["texto que no es YAML", "{{{ no es yaml ]]"],
    ["sin lockfileVersion", "importers:\n  .:\n    dependencies: {}\n"],
  ])("archivo %s → formato no reconocido, sin bloqueo", async (_n, texto) => {
    const { readPnpmLock } = await lock();
    const r = readPnpmLock(texto);
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, NO_RECONOCIDO("pnpm-lock.yaml"))).toBe(true);
  });
});

describe("package-lock.json (L5–L7, B3, B4, S9)", () => {
  it("L5/L6: v3 con dev y optional; omite alias, git, github, org/repo, file, link, workspace, URL, espejo, renombrado y link:true", async () => {
    const { readPackageLock } = await lock();
    const r = readPackageLock(await fx("package-lock-v3.json"));
    expect(r.deps).toEqual([
      dep("npm", "express", "4.18.2"),
      dep("npm", "fsevents", "2.3.3"),
      dep("npm", "vitest", "2.1.4", true),
    ]);
    // 11 omitidas: con-alias, de-github, abreviado, de-archivo, de-enlace, del-workspace, de-url, de-git, de-espejo, renombrado, enlazado.
    expect(r.skipped).toBe(11);
  });

  it("S9: nada de los especificadores omitidos aparece en la salida", async () => {
    const { readPackageLock } = await lock();
    const todo = JSON.stringify(await readPackageLock(await fx("package-lock-v3.json")));
    for (const prohibido of ["barra", "github", "ejemplo.invalid", "usuario", "../", "workspace", "link:", "file:", "otro-nombre"]) {
      expect(todo).not.toContain(prohibido);
    }
  });

  it("L7/B5: v1 → sin dependencias y aviso de no soportado", async () => {
    const { readPackageLock } = await lock();
    const r = readPackageLock(await fx("package-lock-v1.json"));
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, NO_SOPORTADO("package-lock.json"))).toBe(true);
  });

  it("v2 se lee como v3 (campo packages)", async () => {
    const { readPackageLock } = await lock();
    const v2 = JSON.parse(await fx("package-lock-v3.json"));
    v2.lockfileVersion = 2;
    expect(readPackageLock(JSON.stringify(v2)).deps.map((d: any) => d.name)).toEqual(["express", "fsevents", "vitest"]);
  });

  it.each([
    ["vacío", ""],
    ["JSON roto", '{"lockfileVersion": 3, "packages": {'],
    ["un arreglo", "[]"],
  ])("archivo %s → formato no reconocido, sin bloqueo", async (_n, texto) => {
    const { readPackageLock } = await lock();
    const r = readPackageLock(texto);
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, NO_RECONOCIDO("package-lock.json"))).toBe(true);
  });

  it("una dependencia con nombre Unicode no cumple el patrón del schema: se omite", async () => {
    const { readPackageLock } = await lock();
    const t = JSON.stringify({
      lockfileVersion: 3,
      packages: {
        "": { dependencies: { café: "^1.0.0", bueno: "^1.0.0" } },
        "node_modules/café": { version: "1.0.0", resolved: "https://registry.npmjs.org/caf/-/caf-1.0.0.tgz" },
        "node_modules/bueno": { version: "1.0.0", resolved: "https://registry.npmjs.org/bueno/-/bueno-1.0.0.tgz" },
      },
    });
    const r = readPackageLock(t);
    expect(r.deps).toEqual([dep("npm", "bueno", "1.0.0")]);
    expect(r.skipped).toBe(1);
  });
});

describe("poetry (L8–L10)", () => {
  it("L8/L10: grupos, [project].dependencies, nombres normalizados y sin «python»", async () => {
    const { readPoetry } = await lock();
    const r = readPoetry(await fx("poetry.lock"), await fx("pyproject.toml"));
    // Sin dev: django, flask-cors (Flask_Cors normalizado, de [project]), requests. Dev: pytest y sphinx (grupo docs).
    expect(r.deps).toEqual([
      dep("PyPI", "django", "4.2.7"),
      dep("PyPI", "flask-cors", "4.0.0"),
      dep("PyPI", "requests", "2.31.0"),
      dep("PyPI", "pytest", "8.0.0", true),
      dep("PyPI", "sphinx", "7.2.6", true),
    ]);
    expect(r.deps.some((d: any) => d.name === "python")).toBe(false);
  });

  it("L9: paquetes con source git o directory se omiten y se cuentan; la URL no aparece", async () => {
    const { readPoetry } = await lock();
    const r = readPoetry(await fx("poetry.lock"), await fx("pyproject.toml"));
    expect(r.skipped).toBe(2);
    const todo = JSON.stringify(r);
    for (const prohibido of ["ejemplo.invalid", "paquete-git", "paquete-local", "../x", "abc123"]) expect(todo).not.toContain(prohibido);
  });

  it("sin pyproject.toml no hay dependencias directas que leer: sin dependencias y sin lanzar", async () => {
    const { readPoetry } = await lock();
    expect(readPoetry(await fx("poetry.lock"), null).deps).toEqual([]);
  });

  it.each([["vacío", ""], ["basura", "[[package\nname = "]])("poetry.lock %s → sin dependencias y sin lanzar", async (_n, texto) => {
    const { readPoetry } = await lock();
    const r = readPoetry(texto, await fx("pyproject.toml"));
    expect(r.deps).toEqual([]);
  });
});

describe("requirements.txt (L11–L13, B7–B10)", () => {
  it("L11/B7/B8: ==, ===, especificadores y marcadores; deduplica y normaliza", async () => {
    const { readRequirements } = await lock();
    const r = readRequirements(await fx("requirements.txt"));
    // requests aparece dos veces con 2.31.0 (la segunda con extras y marcador) → una. Django>=4, numpy sin versión → null.
    expect(r.deps).toEqual([
      dep("PyPI", "django", null),
      dep("PyPI", "flask-cors", "4.0.0"),
      dep("PyPI", "foo-bar-baz", "1.0"),
      dep("PyPI", "numpy", null),
      dep("PyPI", "requests", "2.31.0"),
    ]);
    expect(r.skipped).toBe(0);
  });

  it("CRLF, BOM y tabulaciones dan lo mismo", async () => {
    const { readRequirements } = await lock();
    const base = readRequirements(await fx("requirements.txt")).deps;
    const t = (await fx("requirements.txt")).replace(/\n/g, "\r\n");
    expect(readRequirements(t).deps).toEqual(base);
    expect(readRequirements("\uFEFF" + t).deps).toEqual(base);
    expect(readRequirements("requests\t==2.31.0\n").deps).toEqual([dep("PyPI", "requests", "2.31.0")]);
  });

  it.each([
    ["django>=4,<5", null],
    ["pkg~=1.4", null],
    ["pkg!=1.0", null],
    ["pkg===2.0.0", "2.0.0"],
  ])("especificador «%s» → versión %s", async (linea, version) => {
    const { readRequirements } = await lock();
    expect(readRequirements(linea + "\n").deps.map((d: any) => d.version)).toEqual([version]);
  });

  it.each([
    ["opción con credenciales (B9)", "--index-url https://usuario:secreto@host.invalid/simple"],
    ["-r otro archivo", "-r otro.txt"],
    ["-e editable", "-e ."],
    ["referencia directa ' @ '", "paquete @ file:///x"],
    ["referencia directa a URL", "paquete @ https://ejemplo.invalid/p.whl"],
    ["git+", "git+https://ejemplo.invalid/x.git#egg=x"],
    ["ruta relativa", "./local"],
    ["ruta absoluta", "/opt/local/pkg"],
    ["URL suelta", "https://ejemplo.invalid/p.whl"],
    ["no cumple PEP 508", "esto no es un requisito!!"],
    ["nombre Unicode", "ñandú==1.0"],
    ["especificador roto", "pkg==="],
    ["extras sin cerrar", "pkg[extra==1.0"],
  ])("L13: línea omitida y contada: %s", async (_n, linea) => {
    const { readRequirements } = await lock();
    const r = readRequirements(linea + "\n");
    expect(r.deps).toEqual([]);
    expect(r.skipped).toBe(1);
    const todo = JSON.stringify(r);
    for (const prohibido of ["secreto", "usuario", "ejemplo.invalid", "file:", "ñandú", "/opt"]) expect(todo).not.toContain(prohibido);
  });

  it("una continuación con «\\» no se acepta", async () => {
    const { readRequirements } = await lock();
    const r = readRequirements("pkg==1.0 \\\n    --hash=sha256:abc\n");
    expect(r.deps).toEqual([]);
    expect(r.skipped).toBeGreaterThanOrEqual(1);
  });

  it("archivo vacío o solo comentarios → sin dependencias, sin omitidas, sin avisos", async () => {
    const { readRequirements } = await lock();
    for (const t of ["", "\n\n", "# solo un comentario\n   \n"]) {
      const r = readRequirements(t);
      expect(r.deps).toEqual([]);
      expect(r.skipped).toBe(0);
      expect(r.notes).toEqual([]);
    }
  });
});

describe("PEP 503 y mezcla (L14–L16, B10, B15)", () => {
  it("L14/B10: normalizePypiName", async () => {
    const { normalizePypiName } = await lock();
    expect(normalizePypiName("Foo_Bar.baz")).toBe("foo-bar-baz");
    expect(normalizePypiName("A--b__c..d")).toBe("a-b-c-d");
    expect(normalizePypiName("Django")).toBe("django");
    expect(normalizePypiName("ya-normal")).toBe("ya-normal");
  });

  it("L15: deduplica por (ecosistema, nombre, versión); dev y no dev → dev:false; dev false primero; versión null al final", async () => {
    const { mergeDeps } = await lock();
    const a = { deps: [dep("npm", "react", "19.0.0", true), dep("npm", "zeta", "1.0.0", true)], skipped: 1, sources: ["pnpm-lock.yaml"], notes: ["n1"] };
    const b = {
      deps: [dep("npm", "react", "19.0.0"), dep("npm", "alfa", null), dep("npm", "alfa", "2.0.0"), dep("npm", "react", "18.0.0"), dep("npm", "alfa", "2.0.0")],
      skipped: 2,
      sources: ["package-lock.json"],
      notes: ["n2"],
    };
    const r = mergeDeps([a, b]);
    expect(r.deps).toEqual([
      dep("npm", "alfa", "2.0.0"),
      dep("npm", "alfa", null),
      dep("npm", "react", "18.0.0"),
      dep("npm", "react", "19.0.0"),
      dep("npm", "zeta", "1.0.0", true),
    ]);
    expect(r.skipped).toBe(3);
    expect(r.notes).toEqual(expect.arrayContaining(["n1", "n2"]));
    expect(r.truncatedFrom).toBeUndefined();
  });

  it("mezclar sin lecturas da vacío", async () => {
    const { mergeDeps } = await lock();
    expect(mergeDeps([]).deps).toEqual([]);
  });

  it("L16/B11: 612 dependencias → 500, las de producción primero, y se informa de cuántas había", async () => {
    const { mergeDeps } = await lock();
    const deps = [
      ...Array.from({ length: 312 }, (_, i) => dep("npm", `dev-${String(i).padStart(4, "0")}`, "1.0.0", true)),
      ...Array.from({ length: 300 }, (_, i) => dep("npm", `prod-${String(i).padStart(4, "0")}`, "1.0.0")),
    ];
    const r = mergeDeps([{ deps, skipped: 0, sources: [], notes: [] }]);
    expect(r.deps).toHaveLength(500);
    expect(r.truncatedFrom).toBe(612);
    expect(r.deps.slice(0, 300).every((d: any) => !d.dev)).toBe(true);
    expect(r.deps.slice(300).every((d: any) => d.dev)).toBe(true);
  });

  it("L16: tope de ítems configurable", async () => {
    const { mergeDeps } = await lock();
    const deps = [dep("npm", "a", "1.0.0"), dep("npm", "b", "1.0.0"), dep("npm", "c", "1.0.0")];
    const r = mergeDeps([{ deps, skipped: 0, sources: [], notes: [] }], { items: 2, bytes: 1_000_000 });
    expect(r.deps.map((d: any) => d.name)).toEqual(["a", "b"]);
    expect(r.truncatedFrom).toBe(3);
  });

  it("L16/M3: tope de 64 KiB serializados", async () => {
    const { mergeDeps } = await lock();
    const largo = "n".repeat(200);
    const deps = Array.from({ length: 400 }, (_, i) => dep("npm", `${largo}${String(i).padStart(4, "0")}`, "1.0.0"));
    const unitario = Buffer.byteLength(JSON.stringify(deps[0]));
    const r = mergeDeps([{ deps, skipped: 0, sources: [], notes: [] }]);
    expect(Buffer.byteLength(JSON.stringify(r.deps))).toBeLessThanOrEqual(64 * 1024);
    expect(r.deps.length).toBeLessThan(400);
    // Cabe casi todo lo que permite el tope: no se trunca de más (margen de una coma por ítem).
    expect(r.deps.length).toBeGreaterThanOrEqual(Math.floor((64 * 1024) / (unitario + 1)) - 1);
    expect(r.truncatedFrom).toBe(400);
  });
});

describe("lectura segura (L17, L18, L20, S7, S8)", () => {
  it("L17: ninguna salida contiene rutas, URLs ni «:»", async () => {
    const { readPnpmLock, readPackageLock, readPoetry, readRequirements } = await lock();
    const salidas = [
      readPnpmLock(await fx("pnpm-9.yaml").then((t) => t.replace("'@escopo/paquete'", "escopo-paquete"))),
      readPackageLock(await fx("package-lock-v3.json")),
      readPoetry(await fx("poetry.lock"), await fx("pyproject.toml")),
      readRequirements("--index-url https://u:t@host.invalid\npaquete @ file:///x\nrequests==2.31.0\n"),
    ];
    for (const s of salidas) {
      for (const d of s.deps) expect(`${d.name}${d.version ?? ""}`).not.toMatch(/:|\.\.\/|https?/);
      expect(s.notes.join("\n")).not.toMatch(/:|\.\.\/|https?|\//);
    }
  });

  it("L18: «__proto__» como clave no contamina nada y «constructor» es un paquete como cualquier otro", async () => {
    const { readPnpmLock, readPackageLock } = await lock();
    const yaml = [
      "lockfileVersion: '9.0'",
      "importers:",
      "  .:",
      "    dependencies:",
      "      __proto__:",
      "        specifier: ^1.0.0",
      "        version: 1.0.0",
      "      constructor:",
      "        specifier: ^1.0.0",
      "        version: 1.0.0",
      "      react:",
      "        specifier: ^19.0.0",
      "        version: 19.0.0",
      "",
    ].join("\n");
    const rp = readPnpmLock(yaml);
    const json = '{"lockfileVersion":3,"packages":{"":{"dependencies":{"__proto__":"^1.0.0","constructor":"^1.0.0","react":"^19.0.0"}},' +
      '"node_modules/__proto__":{"version":"1.0.0","resolved":"https://registry.npmjs.org/x/-/x-1.0.0.tgz"},' +
      '"node_modules/constructor":{"version":"1.0.0","resolved":"https://registry.npmjs.org/constructor/-/constructor-1.0.0.tgz"},' +
      '"node_modules/react":{"version":"19.0.0","resolved":"https://registry.npmjs.org/react/-/react-19.0.0.tgz"}}}';
    const rl = readPackageLock(json);
    for (const r of [rp, rl]) {
      // «__proto__» no cumple el patrón de nombre del schema (empieza por «_»): no se envía.
      expect(r.deps.map((d: any) => d.name)).toEqual(["constructor", "react"]);
    }
    expect(Object.keys(Object.prototype)).toEqual([]);
    expect(({} as any).specifier).toBeUndefined();
    expect(({} as any).version).toBeUndefined();
  });

  it("L20: una línea de 1 MiB no bloquea y el resto se lee", async () => {
    const { readPnpmLock, readRequirements } = await lock();
    const t0 = Date.now();
    const larga = "a".repeat(1024 * 1024);
    const yaml = (await fx("pnpm-9.yaml")).replace("settings:\n", `settings:\n  basura: ${larga}\n`);
    expect(readPnpmLock(yaml).deps.length).toBe(7);
    const req = readRequirements(`${larga}\nrequests==2.31.0\n`);
    expect(req.deps).toEqual([dep("PyPI", "requests", "2.31.0")]);
    expect(req.skipped).toBe(1);
    expect(Date.now() - t0).toBeLessThan(3000);
  });

  it("ReDoS: líneas patológicas de requirements terminan rápido", async () => {
    const { readRequirements } = await lock();
    const t0 = Date.now();
    const patologicas = [
      "a" + "-".repeat(8000) + "!",
      "a[" + "b,".repeat(3900),
      "a==1" + " ".repeat(8000) + "!",
      "a" + "==1,".repeat(1900) + "!",
      "a;" + " and x".repeat(1300) + "!",
    ];
    for (const l of patologicas) expect(readRequirements(l + "\n").deps).toEqual([]);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});

describe("collectDependencies: lectura de archivos (M1, B6, B13, S7, S8)", () => {
  const unirDeps = async (dir: string) => (await lock()).collectDependencies(dir, depsFalsas(dir));

  it("carpeta sin lockfiles → sin dependencias, sin fuentes y sin avisos (la línea «no se encontró» es del CLI)", async () => {
    const dir = await carpetaTemporal();
    const r = await unirDeps(dir);
    expect(r).toMatchObject({ deps: [], skipped: 0, sources: [], notes: [] });
  });

  it("B6: pnpm y package-lock juntos → solo pnpm", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "pnpm-lock.yaml": await fx("pnpm-9.yaml"), "package-lock.json": await fx("package-lock-v3.json") });
    const r = await unirDeps(dir);
    expect(r.sources).toEqual(["pnpm-lock.yaml"]);
    expect(r.deps.some((d: any) => d.name === "zod")).toBe(true);
    expect(r.deps.some((d: any) => d.name === "express")).toBe(false);
  });

  it("poetry.lock gana a requirements.txt; un ecosistema por fuente, ambos ecosistemas se combinan", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, {
      "package-lock.json": await fx("package-lock-v3.json"),
      "poetry.lock": await fx("poetry.lock"),
      "pyproject.toml": await fx("pyproject.toml"),
      "requirements.txt": await fx("requirements.txt"),
    });
    const r = await unirDeps(dir);
    expect(r.sources).toContain("package-lock.json");
    expect(r.sources).toContain("poetry.lock");
    expect(r.sources).not.toContain("requirements.txt");
    expect(r.deps.filter((d: any) => d.ecosystem === "PyPI").map((d: any) => d.name)).not.toContain("numpy");
    expect(r.deps.filter((d: any) => d.ecosystem === "npm").map((d: any) => d.name)).toContain("express");
  });

  it("solo requirements.txt → esa es la fuente", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "requirements.txt": await fx("requirements.txt") });
    const r = await unirDeps(dir);
    expect(r.sources).toEqual(["requirements.txt"]);
    expect(r.deps).toHaveLength(5);
  });

  it("no recorre subcarpetas", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "sub/package-lock.json": await fx("package-lock-v3.json"), "sub/requirements.txt": "requests==2.31.0\n" });
    const r = await unirDeps(dir);
    expect(r.deps).toEqual([]);
    expect(r.sources).toEqual([]);
  });

  it("UTF-8 con BOM se lee igual", async () => {
    const dir = await carpetaTemporal();
    await writeFile(join(dir, "requirements.txt"), "\uFEFFrequests==2.31.0\n");
    expect((await unirDeps(dir)).deps).toEqual([dep("PyPI", "requests", "2.31.0")]);
  });

  it.each(["yarn.lock", "bun.lockb", "uv.lock", "Pipfile.lock"])("%s: aviso de no soportado", async (nombre) => {
    const dir = await carpetaTemporal();
    await escribir(dir, { [nombre]: "contenido-secreto-123\n" });
    const r = await unirDeps(dir);
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, NO_SOPORTADO(nombre))).toBe(true);
    expect(JSON.stringify(r)).not.toContain("contenido-secreto");
  });

  it("pnpm-lock v6 y package-lock v1: aviso de no soportado desde el disco", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "pnpm-lock.yaml": await fx("pnpm-6.yaml") });
    expect(hayNota((await unirDeps(dir)).notes, NO_SOPORTADO("pnpm-lock.yaml"))).toBe(true);
    const dir2 = await carpetaTemporal();
    await escribir(dir2, { "package-lock.json": await fx("package-lock-v1.json") });
    expect(hayNota((await unirDeps(dir2)).notes, NO_SOPORTADO("package-lock.json"))).toBe(true);
  });

  it("B13: lockfile corrupto → aviso sin contenido, sin lanzar", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "package-lock.json": "{ clave-secreta-999 ::: roto" });
    const r = await unirDeps(dir);
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, NO_RECONOCIDO("package-lock.json"))).toBe(true);
    expect(JSON.stringify(r)).not.toContain("clave-secreta");
  });

  it("S7: un symlink a un archivo «clave = valor» no deja nada en las dependencias ni en los avisos", async () => {
    const dir = await carpetaTemporal();
    const fuera = await carpetaTemporal("fuera");
    await writeFile(join(fuera, "secreto.txt"), "API_KEY = sk-ejemplo-12345\nrequests==2.31.0\n");
    await symlink(join(fuera, "secreto.txt"), join(dir, "requirements.txt"));
    const r = await unirDeps(dir);
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, "no se pudo leer requirements.txt")).toBe(true);
    expect(JSON.stringify(r)).not.toMatch(/sk-ejemplo|API_KEY|secreto\.txt|fuera/);
  });

  it("S8: symlink a /dev/zero → aviso sin bloqueo", async () => {
    const dir = await carpetaTemporal();
    await symlink("/dev/zero", join(dir, "requirements.txt"));
    const r = await unirDeps(dir);
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, "no se pudo leer requirements.txt")).toBe(true);
  }, 5000);

  it("S8: un FIFO como lockfile → aviso sin bloqueo", async () => {
    const dir = await carpetaTemporal();
    execFileSync("mkfifo", [join(dir, "package-lock.json")]);
    const r = await unirDeps(dir);
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, "no se pudo leer package-lock.json")).toBe(true);
  }, 5000);

  it("M1: un lockfile de más de 20 MiB se omite con su aviso", async () => {
    const dir = await carpetaTemporal();
    await writeFile(join(dir, "package-lock.json"), Buffer.alloc(20 * 1024 * 1024 + 1, 0x20));
    const r = await unirDeps(dir);
    expect(r.deps).toEqual([]);
    expect(hayNota(r.notes, "package-lock.json pesa más de 20 MiB; se omiten sus dependencias.")).toBe(true);
  }, 15000);
});
