// Cliente de las rutas internas del servidor propio. Nunca imprime cabeceras ni el secreto.
import { leerTexto, RadarError } from "./http.ts";

export interface PaqueteRun { ecosystem: string; name: string; version: string | null }
export interface RunCreado { run_id: number; week: string; packages: PaqueteRun[] }

export function crearApi(d: { fetch: typeof fetch; apiBase: string; secret: string }) {
  async function post(ruta: string, cuerpo: unknown): Promise<any> {
    let res: Response;
    try {
      res = await d.fetch(`${d.apiBase}${ruta}`, {
        method: "POST",
        headers: { authorization: `Bearer ${d.secret}`, "content-type": "application/json" },
        body: JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new RadarError("api_network");
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      throw new RadarError("api_error", res.status);
    }
    const t = await leerTexto(res, 5 * 1024 * 1024);
    return t ? JSON.parse(t) : {};
  }
  return {
    crearRun: (): Promise<RunCreado> => post("/internal/radar/runs", { kind: "cve" }),
    enviarCve: (id: number, cuerpo: { hits: unknown[]; vulns: unknown[] }) => post(`/internal/radar/runs/${id}/cve`, cuerpo),
    terminar: (id: number, cuerpo: { status: "ok" | "failed"; osv_queries: number; error?: string }) =>
      post(`/internal/radar/runs/${id}/finish`, cuerpo),
  };
}
