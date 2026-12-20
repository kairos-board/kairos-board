// L43–L47: estrategia del service worker (h1-web.md §7.3, W20, W25, B5). Lógica pura de E4, se prueba ya.
import { describe, expect, it, vi } from "vitest";
import { crearManejadores, decidir, sePuedeGuardar } from "../../src/sw/estrategia";
import { CacheStorageFalso } from "../datos/falsos";

const ORIGEN = "https://kairos.test";
const u = (ruta: string) => ORIGEN + ruta;

describe("L43 decidir (la regla de /api va antes que la de navigate)", () => {
  it.each([
    ["POST", { method: "POST", url: u("/api/v1/projects"), mode: "cors" }, "pasar"],
    ["GET /api/v1/board", { method: "GET", url: u("/api/v1/board"), mode: "cors" }, "pasar"],
    ["GET /api", { method: "GET", url: u("/api"), mode: "cors" }, "pasar"],
    ["navigate /apiario (no es la API)", { method: "GET", url: u("/apiario"), mode: "navigate" }, "red_primero_shell"],
    ["otro origen", { method: "GET", url: "https://otro.example/assets/a.js", mode: "no-cors" }, "pasar"],
    ["navigate /", { method: "GET", url: u("/"), mode: "navigate" }, "red_primero_shell"],
    ["/assets/a.js", { method: "GET", url: u("/assets/a.js"), mode: "no-cors" }, "cache_primero"],
    ["/sw.js", { method: "GET", url: u("/sw.js"), mode: "same-origin" }, "pasar"],
    ["navigate callback de OAuth", { method: "GET", url: u("/api/v1/auth/github/callback?code=x&state=y"), mode: "navigate" }, "pasar"],
    ["navigate login de OAuth", { method: "GET", url: u("/api/v1/auth/github/login?next=%2F"), mode: "navigate" }, "pasar"],
    // bordes extra
    ["/icons/icon-192.png", { method: "GET", url: u("/icons/icon-192.png"), mode: "no-cors" }, "cache_primero"],
    ["/manifest.webmanifest", { method: "GET", url: u("/manifest.webmanifest"), mode: "same-origin" }, "cache_primero"],
    ["navigate /proyecto/…", { method: "GET", url: u("/proyecto/p_abcdefghijklmnop"), mode: "navigate" }, "red_primero_shell"],
    ["navigate /api/ con query", { method: "GET", url: u("/api/?x=1"), mode: "navigate" }, "pasar"],
    ["HEAD a un estático", { method: "HEAD", url: u("/assets/a.js"), mode: "no-cors" }, "pasar"],
    ["/_headers", { method: "GET", url: u("/_headers"), mode: "same-origin" }, "pasar"],
  ])("%s → %s", (_n, req, esperado) => {
    expect(decidir(req, ORIGEN)).toBe(esperado);
  });
});

function respuestaBasica(cuerpo = "ok", init: ResponseInit = { status: 200 }): Response {
  const r = new Response(cuerpo, init);
  // En Node, Response.type es "default"; en el navegador una respuesta del mismo origen es "basic".
  Object.defineProperty(r, "type", { value: "basic" });
  return r;
}

function req(ruta: string, mode: RequestMode | "navigate" = "same-origin", method = "GET"): Request {
  const r = new Request(u(ruta), { method });
  Object.defineProperty(r, "mode", { value: mode });
  return r;
}

describe("L44 crearManejadores nunca toca /api/", () => {
  it("ninguna caché guarda /api/ y para /api/ responder devuelve null sin llamar a fetch", async () => {
    const caches = new CacheStorageFalso();
    const f = vi.fn(async () => respuestaBasica("<html></html>"));
    const m = crearManejadores({ caches: caches as unknown as CacheStorage, fetch: f as unknown as typeof fetch, cacheName: "kairos-static-actual" });
    await m.instalar();

    // navegación y estático: sí se responden
    const nav = m.responder(req("/", "navigate"));
    expect(nav).not.toBeNull();
    await nav;
    const est = m.responder(req("/assets/x.js", "no-cors"));
    expect(est).not.toBeNull();
    await est;

    f.mockClear();
    const api = [
      req("/api/v1/board", "cors"),
      req("/api/v1/projects/p_abcdefghijklmnop/history", "cors"),
      req("/api/v1/auth/github/callback?code=x&state=y", "navigate"),
      req("/api/v1/auth/github/login?next=%2F", "navigate"),
    ];
    for (const r of api) expect(m.responder(r)).toBeNull();
    expect(f).not.toHaveBeenCalled();
    for (const k of caches.todasLasClaves()) expect(k).not.toContain("/api/");
  });

  it("instalar guarda / y el manifiesto en la caché actual", async () => {
    const caches = new CacheStorageFalso();
    const m = crearManejadores({ caches: caches as unknown as CacheStorage, fetch: vi.fn() as unknown as typeof fetch, cacheName: "kairos-static-actual" });
    await m.instalar();
    expect(await caches.keys()).toEqual(["kairos-static-actual"]);
    const claves = caches.todasLasClaves().map((k) => new URL(k).pathname).sort();
    expect(claves).toEqual(["/", "/manifest.webmanifest"]);
  });
});

describe("L45 navegación sin red", () => {
  it("con / guardado → la copia de /", async () => {
    const caches = new CacheStorageFalso();
    const c = await caches.open("kairos-static-actual");
    await c.put(u("/"), new Response("shell guardado"));
    const f = vi.fn(async () => {
      throw new TypeError("sin red");
    });
    const m = crearManejadores({ caches: caches as unknown as CacheStorage, fetch: f as unknown as typeof fetch, cacheName: "kairos-static-actual" });
    const r = await m.responder(req("/proyecto/p_abcdefghijklmnop", "navigate"))!;
    expect(await r.text()).toBe("shell guardado");
  });

  it("sin nada guardado → Response.error()", async () => {
    const caches = new CacheStorageFalso();
    const f = vi.fn(async () => {
      throw new TypeError("sin red");
    });
    const m = crearManejadores({ caches: caches as unknown as CacheStorage, fetch: f as unknown as typeof fetch, cacheName: "kairos-static-actual" });
    const r = await m.responder(req("/", "navigate"))!;
    expect(r.type).toBe("error");
  });

  it("con red, una navegación correcta se guarda bajo la clave /", async () => {
    const caches = new CacheStorageFalso();
    const f = vi.fn(async () => respuestaBasica("<html>nuevo</html>"));
    const m = crearManejadores({ caches: caches as unknown as CacheStorage, fetch: f as unknown as typeof fetch, cacheName: "kairos-static-actual" });
    await m.responder(req("/proyecto/p_abcdefghijklmnop", "navigate"));
    const claves = caches.todasLasClaves().map((k) => new URL(k).pathname);
    expect(claves).toEqual(["/"]);
  });
});

describe("L46 activar borra solo las kairos-static-* viejas", () => {
  it("quedan kairos-static-actual y otra", async () => {
    const caches = new CacheStorageFalso();
    await caches.open("kairos-static-viejo");
    await caches.open("kairos-static-actual");
    await caches.open("otra");
    const m = crearManejadores({ caches: caches as unknown as CacheStorage, fetch: vi.fn() as unknown as typeof fetch, cacheName: "kairos-static-actual" });
    await m.activar();
    expect((await caches.keys()).sort()).toEqual(["kairos-static-actual", "otra"]);
  });
});

describe("L47 sePuedeGuardar", () => {
  it("200 basic → sí", () => {
    expect(sePuedeGuardar(respuestaBasica())).toBe(true);
  });
  it("404 → no", () => {
    expect(sePuedeGuardar(respuestaBasica("no", { status: 404 }))).toBe(false);
  });
  it("opaque → no", () => {
    const r = new Response("x");
    Object.defineProperty(r, "type", { value: "opaque" });
    expect(sePuedeGuardar(r)).toBe(false);
  });
  it("redirected → no", () => {
    const r = respuestaBasica();
    Object.defineProperty(r, "redirected", { value: true });
    expect(sePuedeGuardar(r)).toBe(false);
  });
  it("Cache-Control: no-store → no", () => {
    expect(sePuedeGuardar(respuestaBasica("x", { status: 200, headers: { "Cache-Control": "private, no-store" } }))).toBe(false);
  });
});

describe("cache_primero no guarda HTML (fallback del SPA de Pages)", () => {
  it("un /icons/ inexistente que responde index.html con 200 no queda guardado", async () => {
    const caches = new CacheStorageFalso();
    const f = vi.fn(async () => respuestaBasica("<html>spa</html>", { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }));
    const m = crearManejadores({ caches: caches as unknown as CacheStorage, fetch: f as unknown as typeof fetch, cacheName: "kairos-static-actual" });
    await m.responder(req("/icons/viejo.png", "no-cors"));
    expect(caches.todasLasClaves()).not.toContain(u("/icons/viejo.png"));
  });

  it("un PNG real sí se guarda", async () => {
    const caches = new CacheStorageFalso();
    const f = vi.fn(async () => respuestaBasica("png", { status: 200, headers: { "Content-Type": "image/png" } }));
    const m = crearManejadores({ caches: caches as unknown as CacheStorage, fetch: f as unknown as typeof fetch, cacheName: "kairos-static-actual" });
    await m.responder(req("/icons/icon-192.png", "no-cors"));
    expect(caches.todasLasClaves()).toContain(u("/icons/icon-192.png"));
  });
});
