// Corrida de CVE del workflow (packages/radar/src/cve.ts). `fetch` falso: nunca hay red real.
// Fuente: h2-diseno.md §1.7 (flujo y OSV B4), §1.8 (logs), §3 (B19–B21) y §4 (W1–W9, S4).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  API_BASE, SECRETO, RUN_ID, batchesDe, clave, correr, correrConReintentos, cveDe, detallesDe, finishDe, hace, paq, vulnSimple,
  type Escenario, type Paquete,
} from "./ayuda.js";

afterEach(() => undefined);

const LEFT: Paquete = { ecosystem: "npm", name: "left-pad", version: "1.3.0" };
const hitsPostedDe = (ll: Awaited<ReturnType<typeof correr>>["llamadas"]) => cveDe(ll).flatMap((l) => l.body.hits as any[]);

describe("flujo feliz", () => {
  it("crea la corrida, consulta OSV, envía los hits y termina ok", async () => {
    const e: Escenario = {
      paquetes: [LEFT],
      vulnsPorPaquete: { [clave(LEFT)]: ["GHSA-aaaa-bbbb-cccc"] },
      detalle: { "GHSA-aaaa-bbbb-cccc": vulnSimple("GHSA-aaaa-bbbb-cccc") },
    };
    const r = await correr(e);
    const primera = r.llamadas[0]!;
    expect(primera.method).toBe("POST");
    expect(primera.url).toBe(`${API_BASE}/internal/radar/runs`);
    expect(primera.body).toEqual({ kind: "cve" });
    const hits = hitsPostedDe(r.llamadas);
    expect(hits).toEqual([{ vuln_id: "GHSA-aaaa-bbbb-cccc", ecosystem: "npm", package: "left-pad", version: "1.3.0" }]);
    const cve = cveDe(r.llamadas)[0]!;
    expect(cve.body.vulns).toHaveLength(1);
    expect(cve.body.vulns[0]).toMatchObject({ id: "GHSA-aaaa-bbbb-cccc", aliases: ["CVE-2026-0001"], summary: "Resumen de ejemplo.", severity: "HIGH" });
    const fin = finishDe(r.llamadas);
    expect(fin).toHaveLength(1);
    expect(fin[0]!.body.status).toBe("ok");
    expect(typeof fin[0]!.body.osv_queries).toBe("number");
    expect(r.resultado).toBe(0); // código de salida 0 (ver informe: el diseño no dice qué devuelve runCve)
  });

  it("sin paquetes: no llama a OSV y termina ok", async () => {
    const r = await correr({ paquetes: [] });
    expect(batchesDe(r.llamadas)).toHaveLength(0);
    expect(finishDe(r.llamadas)[0]!.body.status).toBe("ok");
  });

  it("paquetes sin vulnerabilidades: no se llama a /cve con hits", async () => {
    const r = await correr({ paquetes: [LEFT] });
    expect(hitsPostedDe(r.llamadas)).toEqual([]);
    expect(finishDe(r.llamadas)[0]!.body.status).toBe("ok");
  });

  it("si el servidor responde 409 al crear la corrida, no consulta OSV", async () => {
    const r = await correr({ paquetes: [LEFT], estadoRuns: 409 });
    expect(batchesDe(r.llamadas)).toHaveLength(0);
    expect(r.resultado).not.toBe(0);
  });
});

describe("W1–W3: lotes, deduplicación y paginación de OSV", () => {
  it("W1: un paquete repetido se consulta una sola vez", async () => {
    const r = await correr({ paquetes: [LEFT, { ...LEFT }, paq(1)] });
    const consultas = batchesDe(r.llamadas).flatMap((l) => l.body.queries as any[]);
    expect(consultas).toHaveLength(2);
  });

  it("A OSV solo van ecosistema, nombre y versión; la versión se omite si es null", async () => {
    const r = await correr({ paquetes: [LEFT, { ecosystem: "PyPI", name: "flask", version: null }] });
    const q = batchesDe(r.llamadas)[0]!.body.queries as any[];
    expect(q[0]).toEqual({ package: { ecosystem: "npm", name: "left-pad" }, version: "1.3.0" });
    expect(q[1]).toEqual({ package: { ecosystem: "PyPI", name: "flask" } });
    expect(q[1]).not.toHaveProperty("version");
  });

  it("W3: 2500 paquetes → lotes de 1000, 1000 y 500", async () => {
    const r = await correr({ paquetes: Array.from({ length: 2500 }, (_, i) => paq(i)) });
    const lotes = batchesDe(r.llamadas).map((l) => (l.body.queries as any[]).length);
    expect(lotes).toEqual([1000, 1000, 500]);
  });

  it("W3: exactamente 1000 paquetes caben en un solo lote", async () => {
    const r = await correr({ paquetes: Array.from({ length: 1000 }, (_, i) => paq(i)) });
    expect(batchesDe(r.llamadas).map((l) => (l.body.queries as any[]).length)).toEqual([1000]);
  });

  it("W2: sigue el next_page_token hasta que no haya más y junta los ids de todas las páginas", async () => {
    const k = clave(LEFT);
    const e: Escenario = {
      paquetes: [LEFT],
      vulnsPorPaquete: { [k]: ["GHSA-0001-aaaa-aaaa"] },
      paginas: { [k]: [["GHSA-0002-bbbb-bbbb"], ["GHSA-0003-cccc-cccc"]] },
      detalle: Object.fromEntries(["GHSA-0001-aaaa-aaaa", "GHSA-0002-bbbb-bbbb", "GHSA-0003-cccc-cccc"].map((id) => [id, vulnSimple(id)])),
    };
    const r = await correr(e);
    const conToken = batchesDe(r.llamadas).flatMap((l) => l.body.queries as any[]).filter((q) => q.page_token);
    expect(conToken.map((q) => q.page_token)).toEqual(["pt1", "pt2"]);
    expect(conToken.every((q) => q.package.name === "left-pad")).toBe(true);
    expect(hitsPostedDe(r.llamadas).map((h) => h.vuln_id).sort()).toEqual(["GHSA-0001-aaaa-aaaa", "GHSA-0002-bbbb-bbbb", "GHSA-0003-cccc-cccc"]);
  });

  it("un mismo id para varios paquetes se pide una sola vez al detalle", async () => {
    const a = paq(1);
    const b = paq(2);
    const e: Escenario = {
      paquetes: [a, b],
      vulnsPorPaquete: { [clave(a)]: ["GHSA-comun-0000-0000"], [clave(b)]: ["GHSA-comun-0000-0000"] },
      detalle: { "GHSA-comun-0000-0000": vulnSimple("GHSA-comun-0000-0000") },
    };
    const r = await correr(e);
    expect(detallesDe(r.llamadas)).toHaveLength(1);
    expect(hitsPostedDe(r.llamadas)).toHaveLength(2); // un hit por paquete
  });
});

describe("W4 / B19: reintento y fallo (§1.7 OSV B4)", () => {
  it("W4: ante 500 reintenta una vez; si vuelve a fallar, la corrida termina failed y no se envían hits", async () => {
    const e: Escenario = { paquetes: [LEFT], falloBatch: () => 500 };
    const r = await correrConReintentos(e);
    expect(batchesDe(r.llamadas)).toHaveLength(2); // el intento y un solo reintento
    expect(cveDe(r.llamadas).flatMap((l) => l.body.hits)).toEqual([]);
    const fin = finishDe(r.llamadas);
    expect(fin).toHaveLength(1);
    expect(fin[0]!.body.status).toBe("failed");
    expect(r.resultado).not.toBe(0);
  });

  it("un 429 seguido de un 200 se recupera con el reintento y termina ok", async () => {
    const e: Escenario = { paquetes: [LEFT], falloBatch: (n) => (n === 1 ? 429 : null) };
    const r = await correrConReintentos(e);
    expect(batchesDe(r.llamadas)).toHaveLength(2);
    expect(finishDe(r.llamadas)[0]!.body.status).toBe("ok");
  });

  it("si falla cualquier lote, la corrida termina failed (aunque el primero funcione)", async () => {
    const e: Escenario = { paquetes: Array.from({ length: 1500 }, (_, i) => paq(i)), falloBatch: (n) => (n >= 2 ? 503 : null) };
    const r = await correrConReintentos(e);
    expect(finishDe(r.llamadas)[0]!.body.status).toBe("failed");
  });

  it("un 400 (error del cliente) no se reintenta", async () => {
    const e: Escenario = { paquetes: [LEFT], falloBatch: () => 400 };
    const r = await correrConReintentos(e);
    expect(batchesDe(r.llamadas)).toHaveLength(1);
    expect(finishDe(r.llamadas)[0]!.body.status).toBe("failed");
  });

  it("el error que se envía en finish es corto y no trae nombres de paquete ni cuerpos de respuesta", async () => {
    const e: Escenario = { paquetes: [{ ecosystem: "npm", name: "paquete-privado-xyz", version: "1.0.0" }], falloBatch: () => 500 };
    const r = await correrConReintentos(e);
    const err = String(finishDe(r.llamadas)[0]!.body.error ?? "");
    expect(err.length).toBeLessThanOrEqual(500);
    expect(err).not.toContain("paquete-privado-xyz");
    expect(err).not.toContain("boom"); // cuerpo de la respuesta de OSV
    expect(err).not.toContain(SECRETO);
  });
});

describe("W5: tope de 500 detalles", () => {
  it("600 ids únicos → como máximo 500 GET /v1/vulns/{id}", async () => {
    const ids = Array.from({ length: 600 }, (_, i) => `GHSA-mass-${String(i).padStart(4, "0")}-xxxx`);
    const e: Escenario = {
      paquetes: [LEFT],
      vulnsPorPaquete: { [clave(LEFT)]: ids },
      detalle: Object.fromEntries(ids.map((id) => [id, vulnSimple(id)])),
    };
    const r = await correr(e);
    expect(detallesDe(r.llamadas)).toHaveLength(500);
    expect(hitsPostedDe(r.llamadas).length).toBeLessThanOrEqual(500);
  });

  it("exactamente 500 ids se piden todos", async () => {
    const ids = Array.from({ length: 500 }, (_, i) => `GHSA-mass-${String(i).padStart(4, "0")}-xxxx`);
    const e: Escenario = { paquetes: [LEFT], vulnsPorPaquete: { [clave(LEFT)]: ids }, detalle: Object.fromEntries(ids.map((id) => [id, vulnSimple(id)])) };
    const r = await correr(e);
    expect(detallesDe(r.llamadas)).toHaveLength(500);
  });
});

describe("W6 / B21: filtro de 90 días con versión desconocida", () => {
  const sinVersion: Paquete = { ecosystem: "PyPI", name: "requests", version: null };

  it("versión null: el aviso de hace 2 años no se guarda y el de hace 30 días sí", async () => {
    const e: Escenario = {
      paquetes: [sinVersion],
      vulnsPorPaquete: { [clave(sinVersion)]: ["GHSA-viejo-0000-0000", "GHSA-nuevo-0000-0000"] },
      detalle: {
        "GHSA-viejo-0000-0000": vulnSimple("GHSA-viejo-0000-0000", { published: hace(730) }),
        "GHSA-nuevo-0000-0000": vulnSimple("GHSA-nuevo-0000-0000", { published: hace(30) }),
      },
    };
    const r = await correr(e);
    expect(hitsPostedDe(r.llamadas).map((h) => h.vuln_id)).toEqual(["GHSA-nuevo-0000-0000"]);
    expect(cveDe(r.llamadas).flatMap((l) => l.body.vulns).map((v: any) => v.id)).toEqual(["GHSA-nuevo-0000-0000"]);
  });

  it("borde: de hace 89 días entra; de hace 91, no", async () => {
    const e: Escenario = {
      paquetes: [sinVersion],
      vulnsPorPaquete: { [clave(sinVersion)]: ["GHSA-dia89-0000-0000", "GHSA-dia91-0000-0000"] },
      detalle: {
        "GHSA-dia89-0000-0000": vulnSimple("GHSA-dia89-0000-0000", { published: hace(89) }),
        "GHSA-dia91-0000-0000": vulnSimple("GHSA-dia91-0000-0000", { published: hace(91) }),
      },
    };
    const r = await correr(e);
    expect(hitsPostedDe(r.llamadas).map((h) => h.vuln_id)).toEqual(["GHSA-dia89-0000-0000"]);
  });

  it("con versión conocida, un aviso viejo se conserva (el filtro solo aplica a versión null)", async () => {
    const e: Escenario = {
      paquetes: [LEFT],
      vulnsPorPaquete: { [clave(LEFT)]: ["GHSA-viejo-0000-0000"] },
      detalle: { "GHSA-viejo-0000-0000": vulnSimple("GHSA-viejo-0000-0000", { published: hace(730) }) },
    };
    const r = await correr(e);
    expect(hitsPostedDe(r.llamadas)).toHaveLength(1);
  });

  it("un reloj distinto cambia el resultado: se usa now() inyectado, no Date.now()", async () => {
    const e: Escenario = {
      paquetes: [sinVersion],
      vulnsPorPaquete: { [clave(sinVersion)]: ["GHSA-nuevo-0000-0000"] },
      detalle: { "GHSA-nuevo-0000-0000": vulnSimple("GHSA-nuevo-0000-0000", { published: hace(30) }) },
    };
    const futuro = await correr(e, [], { now: () => new Date("2030-01-01T00:00:00Z") });
    expect(hitsPostedDe(futuro.llamadas)).toEqual([]);
  });
});

describe("W7 / B20: avisos retirados", () => {
  it("un aviso withdrawn se descarta (ni hit ni vuln), con o sin versión", async () => {
    const e: Escenario = {
      paquetes: [LEFT],
      vulnsPorPaquete: { [clave(LEFT)]: ["GHSA-retirado-0000", "GHSA-vigente-0000"] },
      detalle: {
        "GHSA-retirado-0000": vulnSimple("GHSA-retirado-0000", { withdrawn: "2026-11-01T00:00:00Z" }),
        "GHSA-vigente-0000": vulnSimple("GHSA-vigente-0000"),
      },
    };
    const r = await correr(e);
    expect(hitsPostedDe(r.llamadas).map((h) => h.vuln_id)).toEqual(["GHSA-vigente-0000"]);
    expect(cveDe(r.llamadas).flatMap((l) => l.body.vulns).map((v: any) => v.id)).toEqual(["GHSA-vigente-0000"]);
  });
});

describe("severidad y alias", () => {
  it("sin severidad en OSV, severity va null", async () => {
    const e: Escenario = {
      paquetes: [LEFT],
      vulnsPorPaquete: { [clave(LEFT)]: ["GHSA-aaaa-bbbb-cccc"] },
      detalle: { "GHSA-aaaa-bbbb-cccc": vulnSimple("GHSA-aaaa-bbbb-cccc", { database_specific: {} }) },
    };
    const r = await correr(e);
    expect(cveDe(r.llamadas)[0]!.body.vulns[0].severity).toBeNull();
  });
});

describe("A1: trozos de 100 hits sin project_id", () => {
  it("250 hits → 3 POST a /cve de 100, 100 y 50; ninguno trae project_id, user_id ni nombres de proyecto", async () => {
    const paquetes = Array.from({ length: 250 }, (_, i) => paq(i));
    const e: Escenario = {
      paquetes,
      vulnsPorPaquete: Object.fromEntries(paquetes.map((p, i) => [clave(p), [`GHSA-trozo-${String(i).padStart(4, "0")}-x`]])),
      detalle: Object.fromEntries(paquetes.map((_, i) => [`GHSA-trozo-${String(i).padStart(4, "0")}-x`, vulnSimple(`GHSA-trozo-${String(i).padStart(4, "0")}-x`)])),
    };
    const r = await correr(e);
    const trozos = cveDe(r.llamadas);
    expect(trozos.map((l) => l.body.hits.length)).toEqual([100, 100, 50]);
    for (const t of trozos) {
      expect(t.texto).not.toMatch(/project_id|user_id|"name"/);
      expect(Object.keys(t.body).sort()).toEqual(["hits", "vulns"]);
      expect(Object.keys(t.body.hits[0]).sort()).toEqual(["ecosystem", "package", "version", "vuln_id"]);
    }
  });
});

describe("W9 / B4: red permitida y credenciales", () => {
  async function corridaTipica() {
    const e: Escenario = {
      paquetes: [LEFT, paq(2)],
      vulnsPorPaquete: { [clave(LEFT)]: ["GHSA-aaaa-bbbb-cccc"] },
      detalle: { "GHSA-aaaa-bbbb-cccc": vulnSimple("GHSA-aaaa-bbbb-cccc") },
    };
    return correr(e);
  }

  it("W9: fetch solo a api.osv.dev y al apiBase; nunca a otro host", async () => {
    const r = await corridaTipica();
    const permitidos = new Set(["https://api.osv.dev", new URL(API_BASE).origin]);
    for (const l of r.llamadas) expect(permitidos.has(new URL(l.url).origin), l.url).toBe(true);
    expect(r.llamadas.some((l) => new URL(l.url).origin === "https://api.osv.dev")).toBe(true);
  });

  it("el secreto va como Bearer solo al servidor propio y nunca a OSV", async () => {
    const r = await corridaTipica();
    for (const l of r.llamadas) {
      const aOsv = new URL(l.url).origin === "https://api.osv.dev";
      const auth = l.headers.get("authorization");
      if (aOsv) {
        expect(auth, l.url).toBeNull();
        expect(l.texto).not.toContain(SECRETO);
      } else {
        expect(auth, l.url).toBe(`Bearer ${SECRETO}`);
      }
    }
  });

  it("las llamadas a OSV llevan User-Agent kairos-radar", async () => {
    const r = await corridaTipica();
    for (const l of r.llamadas.filter((x) => new URL(x.url).origin === "https://api.osv.dev")) {
      expect(l.headers.get("user-agent")).toBe("kairos-radar");
    }
  });

  it("el id va con encodeURIComponent y los ids de forma inválida (con «/», «..») no se piden", async () => {
    const e: Escenario = {
      paquetes: [LEFT],
      vulnsPorPaquete: { [clave(LEFT)]: ["GHSA-aaaa-bbbb-cccc", "../admin", "a/b", "x y", "GHSA-ok%2Fno"] },
      detalle: { "GHSA-aaaa-bbbb-cccc": vulnSimple("GHSA-aaaa-bbbb-cccc") },
    };
    const r = await correr(e);
    const urls = detallesDe(r.llamadas).map((l) => l.url);
    expect(urls).toEqual(["https://api.osv.dev/v1/vulns/GHSA-aaaa-bbbb-cccc"]);
    expect(hitsPostedDe(r.llamadas).map((h) => h.vuln_id)).toEqual(["GHSA-aaaa-bbbb-cccc"]);
  });
});

describe("S4 / §1.8: logs solo con contadores", () => {
  it("los logs no traen nombres de paquete, ids de vulnerabilidad, resúmenes, URLs ni el secreto", async () => {
    const logs: string[] = [];
    const privado: Paquete = { ecosystem: "npm", name: "@acme/paquete-privado", version: "4.5.6" };
    const e: Escenario = {
      paquetes: [privado, LEFT],
      vulnsPorPaquete: { [clave(privado)]: ["GHSA-secr-eto0-0001"] },
      detalle: { "GHSA-secr-eto0-0001": vulnSimple("GHSA-secr-eto0-0001", { summary: "Texto único del resumen XYZ" }) },
    };
    const r = await correr(e, logs);
    expect(r.logs.length).toBeGreaterThan(0); // hay contadores
    const todo = r.logs.join("\n");
    for (const prohibido of ["paquete-privado", "@acme", "left-pad", "GHSA-", "CVE-2026", "Texto único", SECRETO, "Bearer", "api.osv.dev", "kairos.example"]) {
      expect(todo, prohibido).not.toContain(prohibido);
    }
  });

  it("tampoco en un fallo: ni el cuerpo de la respuesta ni el secreto", async () => {
    const logs: string[] = [];
    const e: Escenario = { paquetes: [{ ecosystem: "npm", name: "paquete-privado-xyz", version: "1.0.0" }], falloBatch: () => 500 };
    await correrConReintentos(e, logs);
    const todo = logs.join("\n");
    for (const prohibido of ["paquete-privado-xyz", "boom", SECRETO]) expect(todo, prohibido).not.toContain(prohibido);
  });
});

describe("W8: cve.ts no importa nada de Claude (prueba estática)", () => {
  const src = (f: string) => readFileSync(join(import.meta.dirname, "..", "src", f), "utf8");

  it("cve.ts no menciona Anthropic, Claude ni su API key", () => {
    const t = src("cve.ts");
    expect(t).not.toMatch(/anthropic|claude|ANTHROPIC_API_KEY/i);
  });

  it("cve.ts solo importa módulos locales o de node: (sin dependencias de terceros)", () => {
    const t = src("cve.ts");
    const imports = [...t.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!);
    for (const i of imports) expect(i.startsWith("./") || i.startsWith("node:"), i).toBe(true);
    expect(imports.every((i) => !/claude|anthropic/i.test(i))).toBe(true);
  });

  it("osv.ts y api.ts tampoco importan nada de Claude", () => {
    for (const f of ["osv.ts", "api.ts"]) expect(src(f)).not.toMatch(/anthropic|claude/i);
  });

  it("el paquete no declara dependencias (package.json)", () => {
    const pkg = JSON.parse(readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8"));
    expect(pkg.dependencies ?? {}).toEqual({});
  });
});
