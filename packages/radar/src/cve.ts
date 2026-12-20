// Corrida semanal de CVE (diseño §1.7). Sin IA, sin dependencias. Los logs son solo contadores.
import { crearApi, type PaqueteRun } from "./api.ts";
import { RadarError } from "./http.ts";
import { getVuln, ID_VALIDO, queryBatch, type ConsultaOsv, type VulnOsv } from "./osv.ts";

const LOTE = 1000;
const MAX_LOTES = 50;
const MAX_DETALLES = 500;
const TROZO_HITS = 100;
const DIAS_VERSION_NULL = 90;
const BIDI_O_CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\u061c\u200e\u200f\u2028\u2029]/;

interface Deps { fetch: typeof fetch; now: () => Date; apiBase: string; secret: string; log: (s: string) => void }

const claveDe = (p: PaqueteRun) => `${p.ecosystem}\u0000${p.name}\u0000${p.version ?? ""}`;
const textoSeguro = (s: unknown, max: number): string | null =>
  typeof s === "string" && s.length > 0 && s.length <= max && !BIDI_O_CONTROL.test(s) ? s : null;

/** Devuelve el código de salida del proceso: 0 bien, distinto de 0 si falló. */
export async function runCve(d: Deps): Promise<number> {
  const api = crearApi(d);
  let run;
  try {
    run = await api.crearRun();
  } catch (e) {
    d.log(`radar: no se pudo crear la corrida (${e instanceof RadarError ? e.code : "error"}${e instanceof RadarError && e.status ? ` ${e.status}` : ""})`);
    return 1;
  }
  let consultas = 0;
  try {
    // Deduplicar paquetes.
    const porClave = new Map<string, PaqueteRun>();
    for (const p of run.packages) porClave.set(claveDe(p), p);
    const paquetes = [...porClave.values()];
    d.log(`radar: paquetes únicos ${paquetes.length}`);

    // Consulta por lotes, siguiendo la paginación.
    const idsPorPaquete = new Map<PaqueteRun, Set<string>>();
    let pendientes: { p: PaqueteRun; token?: string }[] = paquetes.map((p) => ({ p }));
    while (pendientes.length > 0) {
      const siguientes: typeof pendientes = [];
      for (let i = 0; i < pendientes.length; i += LOTE) {
        if (consultas >= MAX_LOTES) throw new RadarError("too_many_batches");
        const trozo = pendientes.slice(i, i + LOTE);
        const queries: ConsultaOsv[] = trozo.map(({ p, token }) => ({
          package: { ecosystem: p.ecosystem, name: p.name },
          ...(p.version !== null ? { version: p.version } : {}),
          ...(token ? { page_token: token } : {}),
        }));
        const resultados = await queryBatch(d.fetch, queries);
        consultas++;
        resultados.forEach((r, j) => {
          const p = trozo[j]!.p;
          const set = idsPorPaquete.get(p) ?? new Set<string>();
          for (const v of r.vulns ?? []) if (typeof v?.id === "string") set.add(v.id);
          idsPorPaquete.set(p, set);
          if (r.next_page_token) siguientes.push({ p, token: r.next_page_token });
        });
      }
      pendientes = siguientes;
    }

    // Detalles: ids únicos y válidos, con tope.
    const unicos: string[] = [];
    const vistos = new Set<string>();
    for (const ids of idsPorPaquete.values()) {
      for (const id of ids) {
        if (!ID_VALIDO.test(id) || vistos.has(id)) continue;
        vistos.add(id);
        unicos.push(id);
      }
    }
    const ids = unicos.slice(0, MAX_DETALLES);
    const detalle = new Map<string, VulnOsv>();
    for (const id of ids) {
      const v = await getVuln(d.fetch, id);
      if (v && !v.withdrawn) detalle.set(id, v);
    }
    const truncados = unicos.length - ids.length;
    d.log(`radar: ids ${unicos.length}, detalles ${ids.length}, vigentes ${detalle.size}`);

    // Hits (con filtro de 90 días si la versión es desconocida).
    const limite = d.now().getTime() - DIAS_VERSION_NULL * 86_400_000;
    const hits: { vuln_id: string; ecosystem: string; package: string; version: string | null }[] = [];
    for (const [p, set] of idsPorPaquete) {
      for (const id of set) {
        const v = detalle.get(id);
        if (!v) continue;
        if (p.version === null) {
          const pub = v.published ? Date.parse(v.published) : NaN;
          if (!(pub >= limite)) continue;
        }
        hits.push({ vuln_id: id, ecosystem: p.ecosystem, package: p.name, version: p.version });
      }
    }

    const aVuln = (v: VulnOsv) => {
      const cvss = Array.isArray(v.severity) ? v.severity.find((x) => typeof x?.score === "string")?.score : undefined;
      const sev = v.database_specific?.severity ?? cvss;
      return {
        id: v.id,
        aliases: (v.aliases ?? []).filter((a) => typeof a === "string" && ID_VALIDO.test(a)).slice(0, 20),
        summary: textoSeguro(v.summary, 500),
        severity: textoSeguro(sev, 100),
        published: v.published ?? null,
        modified: v.modified ?? null,
      };
    };

    let enviados = 0;
    for (let i = 0; i < hits.length; i += TROZO_HITS) {
      const trozo = hits.slice(i, i + TROZO_HITS);
      const idsTrozo = [...new Set(trozo.map((h) => h.vuln_id))];
      await api.enviarCve(run.run_id, { hits: trozo, vulns: idsTrozo.map((id) => aVuln(detalle.get(id)!)) });
      enviados += trozo.length;
    }
    d.log(`radar: lotes OSV ${consultas}, hits enviados ${enviados}`);
    await api.terminar(run.run_id, {
      status: "ok",
      osv_queries: consultas,
      ...(truncados > 0 ? { error: `truncated_ids ${truncados}` } : {}),
    });
    d.log("radar: estado ok");
    return 0;
  } catch (e) {
    const codigo = e instanceof RadarError ? e.code : "unexpected_error";
    const estado = e instanceof RadarError && e.status ? ` ${e.status}` : "";
    d.log(`radar: falló (${codigo}${estado}) tras ${consultas} lotes`);
    try {
      await api.terminar(run.run_id, { status: "failed", osv_queries: consultas, error: `${codigo}${estado}` });
    } catch {
      d.log("radar: no se pudo cerrar la corrida");
    }
    return 1;
  }
}
