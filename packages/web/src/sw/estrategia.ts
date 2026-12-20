// Estrategia del service worker (h1-web.md §7.3, W20, W25, B5). Solo guarda estáticos: nunca toca /api/
// (ni siquiera las navegaciones del login de OAuth, que van antes que la regla de navigate).
export type Estrategia = "pasar" | "red_primero_shell" | "cache_primero";

const PREFIJO_CACHE = "kairos-static-";

export function decidir(req: { method: string; url: string; mode: string }, origen: string): Estrategia {
  if (req.method !== "GET") return "pasar";
  let u: URL;
  try {
    u = new URL(req.url, origen);
  } catch {
    return "pasar";
  }
  if (u.origin !== origen) return "pasar";
  const p = u.pathname;
  if (p === "/api" || p.startsWith("/api/")) return "pasar";
  if (req.mode === "navigate") return "red_primero_shell";
  if (p.startsWith("/assets/") || p.startsWith("/icons/") || p === "/manifest.webmanifest") return "cache_primero";
  return "pasar";
}

/** ok, del mismo origen ("basic"), sin redirección y sin no-store. */
export function sePuedeGuardar(res: Response): boolean {
  return res.ok && res.type === "basic" && !res.redirected && !/no-store/i.test(res.headers.get("Cache-Control") ?? "");
}

export function crearManejadores(deps: { caches: CacheStorage; fetch: typeof fetch; cacheName: string; origen?: string }): {
  instalar(): Promise<void>;
  activar(): Promise<void>;
  responder(req: Request): Promise<Response> | null;
} {
  const abrir = () => deps.caches.open(deps.cacheName);

  async function redPrimeroShell(req: Request): Promise<Response> {
    const shell = new URL("/", req.url).href;
    try {
      const res = await deps.fetch(req);
      if (sePuedeGuardar(res)) {
        const copia = res.clone();
        await (await abrir()).put(shell, copia);
      }
      return res;
    } catch {
      const guardada = await (await abrir()).match(shell);
      return guardada ?? Response.error();
    }
  }

  async function cachePrimero(req: Request): Promise<Response> {
    const cache = await abrir();
    const guardada = await cache.match(req);
    if (guardada) return guardada;
    try {
      const res = await deps.fetch(req);
      // Pages responde index.html con 200 ante una ruta que no existe: nunca guardar HTML como si fuera un estático.
      const esHtml = /text\/html/i.test(res.headers.get("Content-Type") ?? "");
      if (sePuedeGuardar(res) && !esHtml) await cache.put(req, res.clone());
      return res;
    } catch {
      return Response.error();
    }
  }

  return {
    async instalar() {
      await (await abrir()).addAll(["/", "/manifest.webmanifest"]);
    },
    async activar() {
      for (const k of await deps.caches.keys()) {
        if (k.startsWith(PREFIJO_CACHE) && k !== deps.cacheName) await deps.caches.delete(k);
      }
    },
    responder(req) {
      const origen = deps.origen ?? new URL(req.url).origin;
      switch (decidir({ method: req.method, url: req.url, mode: req.mode }, origen)) {
        case "pasar":
          return null;
        case "red_primero_shell":
          return redPrimeroShell(req);
        case "cache_primero":
          return cachePrimero(req);
      }
    },
  };
}
