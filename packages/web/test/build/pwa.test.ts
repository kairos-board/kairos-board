// E4 en el bundle (h1-web.md §11.4 B4, DW13): sw.js sin imports, con el id de build y con los íconos copiados.
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WEB } from "../estatico/fuente";

const SHA_A = "aaaaaaaaaaaaffff"; // se recorta a 12: «aaaaaaaaaaaa»
const SHA_B = "bbbbbbbbbbbbffff";
const dirs: string[] = [];
let a = "";
let b = "";
let fallo: unknown = null;

async function construir(sha: string): Promise<string> {
  const salida = mkdtempSync(join(tmpdir(), "kairos-web-pwa-"));
  dirs.push(salida);
  const antes = process.env.GITHUB_SHA;
  process.env.GITHUB_SHA = sha;
  try {
    await build({ root: WEB, configFile: join(WEB, "vite.config.ts"), logLevel: "silent", build: { outDir: salida, emptyOutDir: true } });
  } finally {
    if (antes === undefined) delete process.env.GITHUB_SHA;
    else process.env.GITHUB_SHA = antes;
  }
  return salida;
}

beforeAll(async () => {
  try {
    a = await construir(SHA_A);
    b = await construir(SHA_B);
  } catch (e) {
    fallo = e;
  }
}, 120_000);

afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

describe("B4 dist/sw.js", () => {
  it("es un script clásico: sin import ni export en el nivel superior", () => {
    expect(fallo).toBeNull();
    const t = readFileSync(join(a, "sw.js"), "utf8");
    expect(t).not.toMatch(/^\s*import[\s{*"']/m);
    expect(t).not.toMatch(/^\s*export[\s{*]/m);
    expect(t).not.toMatch(/\bimport\s*\(/);
  });

  it("contiene la regla de /api/ y el prefijo de la caché", () => {
    const t = readFileSync(join(a, "sw.js"), "utf8");
    expect(t).toContain("/api/");
    expect(t).toContain("kairos-static-");
  });

  it("__BUILD_ID__ queda sustituido por el commit recortado a 12", () => {
    const t = readFileSync(join(a, "sw.js"), "utf8");
    expect(t).not.toContain("__BUILD_ID__");
    expect(t).toContain("aaaaaaaaaaaa");
    expect(t).not.toContain("aaaaaaaaaaaaf");
  });

  it("otro commit cambia los bytes de sw.js (el navegador lo actualiza y activar limpia las cachés viejas)", () => {
    expect(readFileSync(join(a, "sw.js"))).not.toEqual(readFileSync(join(b, "sw.js")));
  });

  it("no menciona el almacenamiento de la copia sin red", () => {
    expect(readFileSync(join(a, "sw.js"), "utf8")).not.toMatch(/localStorage|indexedDB|kairos\.copia/);
  });
});

describe("W24 dist con los íconos del manifiesto", () => {
  it("cada ícono del manifiesto y el apple-touch-icon existen en dist/", () => {
    expect(fallo).toBeNull();
    const m = JSON.parse(readFileSync(join(a, "manifest.webmanifest"), "utf8")) as { icons?: { src: string }[] };
    expect((m.icons ?? []).length).toBeGreaterThanOrEqual(3);
    for (const i of m.icons ?? []) expect(existsSync(join(a, ...i.src.split("/").filter(Boolean))), i.src).toBe(true);
    const html = readFileSync(join(a, "index.html"), "utf8");
    const href = html.match(/<link[^>]*rel="apple-touch-icon"[^>]*href="([^"]+)"/i)?.[1] ?? "";
    expect(href).not.toBe("");
    expect(existsSync(join(a, ...href.split("/").filter(Boolean)))).toBe(true);
  });

  it("index.html construido sigue enlazando el manifiesto", () => {
    expect(readFileSync(join(a, "index.html"), "utf8")).toMatch(/rel="manifest"/);
  });
});
