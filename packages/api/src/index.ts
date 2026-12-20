// Manejador fetch portable de la API (diseño h1-api.md §1.1 y §6.1). Lo usan el puente de Pages Functions
// (packages/web/functions/api/[[path]].ts) y el Worker de desarrollo (src/worker.ts).
import { defaultDeps, type Deps } from "./deps.js";
import { isKnownEnvironment, type Env } from "./env.js";
import { internalError, json, notFound } from "./errors.js";
import { API_PREFIX } from "./limits.js";
import { dispatch, type Route } from "./router.js";
import { callback, devLogin, devLoginVisible, login, logout } from "./routes/auth.js";
import { board, createProject, patchProject, projectHistory, removeProject, rotateProjectToken } from "./routes/projects.js";
import { conCredencial, cobrar, crearCorrida, radarVisible, recibirCve, reservar, terminar } from "./routes/radar-internal.js";
import { postSnapshot } from "./routes/snapshots.js";

export type { Env } from "./env.js";
export type { Deps } from "./deps.js";

const V1 = `${API_PREFIX}/v1`;
const ID = "([^/]+)";

const routes: Route[] = [
  { pattern: new RegExp(`^${V1}/health$`), methods: { GET: async () => json(200, { ok: true, api: "v1" }) } },
  { pattern: new RegExp(`^${V1}/auth/github/login$`), methods: { GET: login } },
  { pattern: new RegExp(`^${V1}/auth/github/callback$`), methods: { GET: callback } },
  { pattern: new RegExp(`^${V1}/auth/logout$`), methods: { POST: logout } },
  { pattern: new RegExp(`^${V1}/auth/dev-login$`), methods: { POST: devLogin }, visible: devLoginVisible },
  { pattern: new RegExp(`^${V1}/board$`), methods: { GET: board } },
  { pattern: new RegExp(`^${V1}/projects$`), methods: { POST: createProject } },
  { pattern: new RegExp(`^${V1}/projects/${ID}$`), methods: { PATCH: patchProject, DELETE: removeProject } },
  { pattern: new RegExp(`^${V1}/projects/${ID}/token$`), methods: { POST: rotateProjectToken } },
  { pattern: new RegExp(`^${V1}/projects/${ID}/history$`), methods: { GET: projectHistory } },
  { pattern: new RegExp(`^${V1}/snapshots$`), methods: { POST: postSnapshot } },
  // Rutas internas del radar (h2-diseno.md §1.9): solo con RADAR_SECRET y su credencial; si no, 404.
  { pattern: new RegExp(`^${V1}/internal/radar/runs$`), methods: { POST: conCredencial(crearCorrida) }, visible: radarVisible },
  { pattern: new RegExp(`^${V1}/internal/radar/runs/(\\d{1,15})/cve$`), methods: { POST: conCredencial(recibirCve) }, visible: radarVisible },
  { pattern: new RegExp(`^${V1}/internal/radar/runs/(\\d{1,15})/reserve$`), methods: { POST: conCredencial(reservar) }, visible: radarVisible },
  { pattern: new RegExp(`^${V1}/internal/radar/runs/(\\d{1,15})/charge$`), methods: { POST: conCredencial(cobrar) }, visible: radarVisible },
  { pattern: new RegExp(`^${V1}/internal/radar/runs/(\\d{1,15})/finish$`), methods: { POST: conCredencial(terminar) }, visible: radarVisible },
];

/** Cabeceras de todas las respuestas (§4.1 y H1-5). Sin CORS: nunca Access-Control-*. */
function conCabeceras(res: Response): Response {
  const h = res.headers;
  h.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Cache-Control", "no-store");
  return res;
}

/** H1-9: solo pathname, status y code; nunca query, cuerpos, cabeceras ni mensajes de error. */
function registrar(pathname: string, status: number, code: string): void {
  console.error(JSON.stringify({ path: pathname, status, code }));
}

export function createHandler(overrides: Partial<Deps> = {}): (req: Request, env: Env) => Promise<Response> {
  const deps: Deps = { ...defaultDeps, ...overrides };
  return async (req, env) => {
    const url = new URL(req.url);
    try {
      if (!isKnownEnvironment(env.ENVIRONMENT)) {
        registrar(url.pathname, 500, "internal");
        return conCabeceras(internalError());
      }
      if (url.pathname !== API_PREFIX && !url.pathname.startsWith(`${API_PREFIX}/`)) return conCabeceras(notFound());
      return conCabeceras(await dispatch(routes, { req, env, deps, url }));
    } catch {
      registrar(url.pathname, 500, "internal");
      return conCabeceras(internalError());
    }
  };
}

export const handler = createHandler();
