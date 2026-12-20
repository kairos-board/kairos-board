// E4 (C18, W24): manifiesto, íconos, registro y forma del service worker (h1-web.md §7.3, DW13; alcance E4).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { leer, SRC, WEB } from "./fuente";

const publico = (...p: string[]) => join(WEB, "public", ...p);
const manifiesto = () => JSON.parse(readFileSync(publico("manifest.webmanifest"), "utf8")) as Record<string, unknown> & {
  icons?: { src: string; sizes: string; type: string; purpose?: string }[];
};

/** Ancho y alto de un PNG leídos de la cabecera IHDR (bytes 16–23). */
function dimensionesPng(ruta: string): { w: number; h: number } | null {
  const b = readFileSync(ruta);
  const firma = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (b.length < 24 || !b.subarray(0, 8).equals(firma)) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

describe("W24 manifiesto instalable", () => {
  it("nombre, modo standalone, alcance y colores", () => {
    const m = manifiesto();
    expect(m.name).toBe("Kairos Board");
    expect(m.short_name).toBe("Kairos");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/");
    expect(m.scope).toBe("/");
    expect(m.lang).toBe("es");
    expect(m.theme_color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(m.background_color).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it("declara íconos de 192 y 512 px en PNG, y uno 512 maskable", () => {
    const iconos = manifiesto().icons ?? [];
    const por = (tam: string, proposito?: string) => iconos.find((i) => i.sizes === tam && i.type === "image/png" && (i.purpose ?? "any") === (proposito ?? "any"));
    expect(por("192x192")).toBeTruthy();
    expect(por("512x512")).toBeTruthy();
    expect(por("512x512", "maskable")).toBeTruthy();
  });

  it("cada ícono es una ruta local bajo /icons/, existe en public/ y es un PNG del tamaño declarado", () => {
    const iconos = manifiesto().icons ?? [];
    expect(iconos.length).toBeGreaterThanOrEqual(3);
    for (const i of iconos) {
      expect(i.src).toMatch(/^\/icons\/[\w.-]+\.png$/); // sin data:, sin otro origen, sin «..»
      const ruta = publico(...i.src.split("/").filter(Boolean));
      expect(existsSync(ruta), i.src).toBe(true);
      const [w, h] = i.sizes.split("x").map(Number);
      expect(dimensionesPng(ruta), i.src).toEqual({ w, h });
    }
  });

  it("los íconos y el manifiesto no meten nombres ni datos del autor", () => {
    expect(readFileSync(publico("manifest.webmanifest"), "utf8")).not.toMatch(/@|https?:\/\//);
  });
});

describe("W24 index.html para iOS y color de la barra", () => {
  const html = () => readFileSync(join(WEB, "index.html"), "utf8");

  it("apple-touch-icon de 180 px que existe", () => {
    const m = html().match(/<link[^>]*rel="apple-touch-icon"[^>]*>/i);
    expect(m).not.toBeNull();
    const href = m![0].match(/href="([^"]+)"/)?.[1] ?? "";
    expect(href).toMatch(/^\/icons\/[\w.-]+\.png$/);
    const ruta = publico(...href.split("/").filter(Boolean));
    expect(existsSync(ruta)).toBe(true);
    expect(dimensionesPng(ruta)).toEqual({ w: 180, h: 180 });
  });

  it("<meta name=\"theme-color\"> igual al del manifiesto", () => {
    const m = html().match(/<meta[^>]*name="theme-color"[^>]*content="([^"]+)"/i);
    expect(m?.[1]?.toLowerCase()).toBe(String(manifiesto().theme_color).toLowerCase());
  });
});

describe("E4 registro del service worker", () => {
  it("main.tsx importa y llama a registrarSW", () => {
    const t = leer(join(SRC, "main.tsx"));
    expect(t).toMatch(/import\s*\{\s*registrarSW\s*\}\s*from\s*"\.\/sw\/registrar"/);
    expect(t).toMatch(/\bregistrarSW\(\)/);
  });
});

describe("DW13 forma de sw.ts y estrategia.ts", () => {
  const sw = () => leer(join(SRC, "sw", "sw.ts"));

  it("el nombre de la caché lleva __BUILD_ID__, y activa con skipWaiting y clients.claim", () => {
    expect(sw()).toMatch(/cacheName:\s*"kairos-static-"\s*\+\s*__BUILD_ID__/);
    expect(sw()).toContain("skipWaiting()");
    expect(sw()).toContain("clients.claim()");
  });

  it("el SW no toca localStorage, IndexedDB ni sessionStorage (la copia sin red no vive en él)", () => {
    for (const f of ["sw.ts", "estrategia.ts"]) {
      const t = leer(join(SRC, "sw", f));
      expect(t, f).not.toMatch(/localStorage|indexedDB|sessionStorage|kairos\.copia/);
    }
  });

  it("el SW solo importa estrategia.ts (se integra en un único archivo)", () => {
    const imports = [...sw().matchAll(/^\s*import\s[^;]*from\s*"([^"]+)"/gm)].map((m) => m[1]);
    expect(imports).toEqual(["./estrategia"]);
  });
});
