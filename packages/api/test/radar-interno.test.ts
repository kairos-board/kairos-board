// H2 · rutas internas del radar: credencial, corrida de CVE, validación de /cve, finish, abandono y purga.
// Fuente: h2-diseno.md §1.7, §1.9, §1.10, §3 (B20–B24, B28, B30, B31) y §4 (A6, A7, A10, A12, A13, S1–S3, B1).
import { beforeEach, describe, expect, it } from "vitest";
import { AHORA, DB, DIA_MS, cabecerasAccessControl, errorDe, pedir, mutacion, usuarioConSesion } from "./ayuda.js";
import {
  ENV_RADAR, MAXIMOS, MONTO_RESERVA, SECRETO, SECRETO_NEXT, SEMANA, crearCorrida, cuenta, dep, fijarGasto, interno, json, limpiarRadar,
  presupuesto, proyectoRadar,
} from "./ayuda-radar.js";

beforeEach(limpiarRadar);

const dias = (n: number) => new Date(AHORA.getTime() - n * DIA_MS);
const semanasAtras = (n: number) => dias(7 * n);

describe("B1 / B30 / B31: credencial de /internal/* (§1.9)", () => {
  it("B30: sin RADAR_SECRET en el entorno todas las rutas internas dan 404, incluso con un Bearer", async () => {
    for (const ruta of ["runs", "runs/1/cve", "runs/1/reserve", "runs/1/charge", "runs/1/finish"]) {
      const res = await interno(ruta, { env: { RADAR_SECRET: undefined }, body: { kind: "cve" }, secreto: "lo-que-sea" });
      expect(res.status, ruta).toBe(404);
    }
  });

  it("el secreto correcto entra; uno equivocado, uno vacío o la ausencia de cabecera no", async () => {
    expect((await interno("runs", { body: { kind: "cve" } })).status).toBe(201);
    for (const s of ["otro-secreto", "", SECRETO + "x", SECRETO.slice(0, -1)]) {
      const res = await interno("runs", { secreto: s, body: { kind: "cve", force: true } });
      expect([401, 403, 404], `«${s}»`).toContain(res.status);
    }
    const sin = await interno("runs", { secreto: null, body: { kind: "cve", force: true } });
    expect([401, 403, 404]).toContain(sin.status);
    expect(await cuenta("radar_runs")).toBe(1); // solo la primera
  });

  it("B31: el Bearer igual a RADAR_SECRET_NEXT también se acepta, y el principal sigue valiendo durante la rotación", async () => {
    const env = { RADAR_SECRET_NEXT: SECRETO_NEXT };
    const primera = await interno("runs", { env, secreto: SECRETO_NEXT, body: { kind: "cve" } });
    expect(primera.status).toBe(201);
    await interno(`runs/${(await json(primera)).run_id}/finish`, { env, body: { status: "ok" } });
    expect((await interno("runs", { env, secreto: SECRETO, body: { kind: "cve", force: true } })).status).toBe(201);
    const mal = await interno("runs", { env, secreto: "ni-uno-ni-otro", body: { kind: "cve", force: true } });
    expect([401, 403, 404]).toContain(mal.status);
  });

  it("sin RADAR_SECRET_NEXT, un Bearer vacío o «undefined» no cuela por la comparación con NEXT", async () => {
    for (const s of ["", "undefined", "null"]) {
      const res = await interno("runs", { secreto: s, body: { kind: "cve" } });
      expect([401, 403, 404]).toContain(res.status);
    }
  });

  it("una sesión o un token de proyecto no abren /internal/*: 404", async () => {
    const { userId, cookie } = await usuarioConSesion();
    const P = await proyectoRadar(userId);
    const conSesion = await pedir("/internal/radar/runs", { method: "POST", headers: mutacion(cookie), body: '{"kind":"cve"}', env: ENV_RADAR as never });
    expect(conSesion.status).toBe(404);
    const conToken = await interno("runs", { secreto: P.token, body: { kind: "cve" } });
    expect(conToken.status).toBe(404);
  });

  it("no hay CORS: un preflight da 404 y ninguna respuesta lleva Access-Control-*", async () => {
    const pre = await pedir("/internal/radar/runs", {
      method: "OPTIONS",
      headers: { Origin: "https://otro.example", "Access-Control-Request-Method": "POST" },
      env: ENV_RADAR as never,
    });
    expect(pre.status).toBe(404);
    expect(cabecerasAccessControl(pre)).toEqual([]);
    const ok = await interno("runs", { body: { kind: "cve" }, headers: { Origin: "https://otro.example" } });
    expect(cabecerasAccessControl(ok)).toEqual([]);
  });
});

describe("A6 / S1: POST /runs {kind:'cve'} (§1.7 paso 1)", () => {
  async function escenario() {
    const a = await usuarioConSesion(1, "ana");
    const b = await usuarioConSesion(2, "beto");
    const ok1 = await proyectoRadar(a.userId, { nombre: "Proyecto Secreto Uno", deps: [dep("left-pad", "1.3.0"), dep("flask", "3.0.0", "PyPI"), dep("sin-version", null)] });
    const ok2 = await proyectoRadar(b.userId, { nombre: "Otro Nombre Privado", deps: [dep("left-pad", "1.3.0"), dep("react", "19.0.0")], pushHace: 27 });
    const apagado = await proyectoRadar(a.userId, { nombre: "Apagado", encendido: false, deps: [dep("fantasma", "9.9.9")] });
    const sinDeps = await proyectoRadar(a.userId, { nombre: "SinDeps", deps: null });
    const inactivo = await proyectoRadar(b.userId, { nombre: "Inactivo", deps: [dep("viejo", "1.0.0")], pushHace: 29 });
    return { ok1, ok2, apagado, sinDeps, inactivo };
  }

  it("201 {run_id, week, packages} con paquetes únicos de los proyectos elegidos; los demás quedan off/no_deps/inactive", async () => {
    const e = await escenario();
    const res = await interno("runs", { body: { kind: "cve" } });
    expect(res.status).toBe(201);
    const j = await json(res);
    expect(Object.keys(j).sort()).toEqual(["packages", "run_id", "week"]);
    expect(j.week).toBe(SEMANA);
    // left-pad 1.3.0 aparece en dos proyectos y en la lista una sola vez; «fantasma» (apagado) y «viejo» (inactivo) no.
    const ordenar = (l: any[]) => [...l].sort((x, y) => (x.ecosystem + x.name + x.version).localeCompare(y.ecosystem + y.name + y.version));
    expect(ordenar(j.packages)).toEqual(
      ordenar([
        { ecosystem: "npm", name: "left-pad", version: "1.3.0" },
        { ecosystem: "PyPI", name: "flask", version: "3.0.0" },
        { ecosystem: "npm", name: "sin-version", version: null },
        { ecosystem: "npm", name: "react", version: "19.0.0" },
      ]),
    );
    const estados = Object.fromEntries(
      (await DB.prepare("SELECT project_id, status, deps_json FROM radar_run_projects WHERE run_id = ?1").bind(j.run_id).all<{ project_id: string; status: string; deps_json: string | null }>()).results.map(
        (r) => [r.project_id, r],
      ),
    );
    expect(estados[e.ok1.id]!.status).toBe("ok");
    expect(estados[e.ok2.id]!.status).toBe("ok");
    expect(estados[e.apagado.id]!.status).toBe("off");
    expect(estados[e.sinDeps.id]!.status).toBe("no_deps");
    expect(estados[e.inactivo.id]!.status).toBe("inactive");
    // deps_json es copia de radar_deps solo en los «ok».
    const radarDeps = (await DB.prepare("SELECT radar_deps FROM projects WHERE id = ?1").bind(e.ok1.id).first<{ radar_deps: string }>())!.radar_deps;
    expect(estados[e.ok1.id]!.deps_json).toBe(radarDeps);
    expect(estados[e.apagado.id]!.deps_json).toBeNull();
    expect(estados[e.inactivo.id]!.deps_json).toBeNull();
    const fila = await DB.prepare("SELECT * FROM radar_runs WHERE id = ?1").bind(j.run_id).first<Record<string, unknown>>();
    expect(fila).toMatchObject({ kind: "cve", week: SEMANA, status: "running", started_at: AHORA.toISOString(), finished_at: null, cost_usd_micros: 0, input_tokens: 0 });
  });

  it("S1 (A1): la respuesta no trae project_id, user_id, ids de proyecto ni nombres", async () => {
    const e = await escenario();
    const texto = await (await interno("runs", { body: { kind: "cve" } })).text();
    for (const prohibido of ["project_id", "user_id", "p_", e.ok1.id, e.ok2.id, "Secreto", "Privado", "ana", "beto", "deps_json"]) {
      expect(texto, prohibido).not.toContain(prohibido);
    }
  });

  it("sin proyectos elegibles: 201 con packages vacío", async () => {
    const res = await interno("runs", { body: { kind: "cve" } });
    expect(res.status).toBe(201);
    expect((await json(res)).packages).toEqual([]);
  });

  it("kind inválido, ausente o cuerpo roto → 422 invalid_body", async () => {
    for (const body of [{ kind: "otra" }, {}, { kind: "cve", force: "sí" }, "no-json"]) {
      const res = await interno("runs", { body });
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect((await errorDe(res)).code).toBe("invalid_body");
    }
  });
});

describe("A7 / B22 / B28: run_exists, force y abandono (§1.9)", () => {
  it("con una corrida ok esta semana: 409 run_exists con el mensaje del diseño; con force, 201", async () => {
    const a = await interno("runs", { body: { kind: "cve" } });
    const { run_id } = await json(a);
    expect((await interno(`runs/${run_id}/finish`, { body: { status: "ok", osv_queries: 1 } })).status).toBe(200);
    const b = await interno("runs", { body: { kind: "cve" } });
    expect(b.status).toBe(409);
    const e = await errorDe(b);
    expect(e.code).toBe("run_exists");
    expect(e.message).toBe("Ya hay una corrida cve correcta esta semana; usa force para repetirla.");
    const c = await interno("runs", { body: { kind: "cve", force: true } });
    expect(c.status).toBe(201);
    expect((await json(c)).run_id).not.toBe(run_id);
  });

  it("una corrida failed no bloquea la siguiente (sin force)", async () => {
    const { run_id } = await json(await interno("runs", { body: { kind: "cve" } }));
    await interno(`runs/${run_id}/finish`, { body: { status: "failed", error: "OSV no respondió" } });
    expect((await interno("runs", { body: { kind: "cve" } })).status).toBe(201);
  });

  it("con otra corrida del mismo tipo en curso (menos de 2 h): 409 run_running con el mensaje del diseño", async () => {
    await crearCorrida("cve", { status: "running", startedAt: new Date(AHORA.getTime() - 3_600_000) });
    const res = await interno("runs", { body: { kind: "cve", force: true } });
    expect(res.status).toBe(409);
    const e = await errorDe(res);
    expect(e.code).toBe("run_running");
    expect(e.message).toBe("Hay una corrida cve en curso.");
  });

  it("B28: una running de más de 2 h pasa a abandoned y su reserva abierta se cobra COMPLETA; la nueva corrida se crea", async () => {
    const vieja = await crearCorrida("cve", { status: "running", startedAt: new Date(AHORA.getTime() - 3 * 3_600_000) });
    await fijarGasto(100_000, SEMANA, 2_000_000, MONTO_RESERVA);
    await DB.prepare("INSERT INTO radar_reservations (run_id, week, amount, created_at) VALUES (?1, ?2, ?3, ?4)")
      .bind(vieja, SEMANA, MONTO_RESERVA, AHORA.toISOString()).run();
    const res = await interno("runs", { body: { kind: "cve" } });
    expect(res.status).toBe(201);
    const f = await DB.prepare("SELECT status, finished_at FROM radar_runs WHERE id = ?1").bind(vieja).first<{ status: string; finished_at: string | null }>();
    expect(f!.status).toBe("abandoned");
    expect(f!.finished_at).not.toBeNull();
    expect(await presupuesto()).toMatchObject({ spent_micros: 100_000 + MONTO_RESERVA, reserved_micros: 0 });
    const r = await DB.prepare("SELECT settled_at FROM radar_reservations WHERE run_id = ?1").bind(vieja).first<{ settled_at: string | null }>();
    expect(r!.settled_at).not.toBeNull();
  });

  it("el abandono es por tipo: una news vieja no se toca al crear una cve", async () => {
    const news = await crearCorrida("news", { status: "running", startedAt: new Date(AHORA.getTime() - 3 * 3_600_000) });
    await interno("runs", { body: { kind: "cve" } });
    expect((await DB.prepare("SELECT status FROM radar_runs WHERE id = ?1").bind(news).first<{ status: string }>())!.status).toBe("running");
  });
});

/** Corrida cve con un proyecto que usa left-pad@1.3.0 y flask@3.0.0. */
async function corridaConProyecto() {
  const { userId } = await usuarioConSesion(1, "ana");
  await proyectoRadar(userId, { deps: [dep("left-pad", "1.3.0"), dep("flask", "3.0.0", "PyPI"), dep("sinver", null)] });
  const { run_id } = await json(await interno("runs", { body: { kind: "cve" } }));
  return run_id as number;
}
const vuln = (id: string, extra: Record<string, unknown> = {}) => ({ id, aliases: ["CVE-2026-0001"], summary: "Desbordamiento en la función X.", severity: "HIGH", published: "2026-12-01T00:00:00Z", modified: "2026-12-02T00:00:00Z", ...extra });
const hit = (vuln_id: string, o: Record<string, unknown> = {}) => ({ vuln_id, ecosystem: "npm", package: "left-pad", version: "1.3.0", ...o });

describe("POST /runs/:id/cve (§1.9, A1, A12, S2, S3, B23, B24)", () => {
  it("acepta un hit de un paquete de la corrida: {accepted, discarded}, guarda hits y osv_vulns", async () => {
    const id = await corridaConProyecto();
    const res = await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-cccc")], vulns: [vuln("GHSA-aaaa-bbbb-cccc")] } });
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ accepted: 1, discarded: 0 });
    expect(await cuenta("radar_cve_hits", `run_id = ${id}`)).toBe(1);
    const v = await DB.prepare("SELECT * FROM osv_vulns WHERE id = 'GHSA-aaaa-bbbb-cccc'").first<Record<string, unknown>>();
    expect(v).toMatchObject({ summary: "Desbordamiento en la función X.", severity: "HIGH" });
    expect(JSON.parse(v!["aliases"] as string)).toEqual(["CVE-2026-0001"]);
  });

  it("B23 / S2: un hit de un paquete ajeno a la corrida se descarta y se cuenta; los buenos se aceptan", async () => {
    const id = await corridaConProyecto();
    const res = await interno(`runs/${id}/cve`, {
      body: { hits: [hit("GHSA-aaaa-bbbb-cccc"), hit("GHSA-dddd-eeee-ffff", { package: "ajeno" }), hit("GHSA-gggg-hhhh-iiii", { version: "9.9.9" })], vulns: [vuln("GHSA-aaaa-bbbb-cccc"), vuln("GHSA-dddd-eeee-ffff"), vuln("GHSA-gggg-hhhh-iiii")] },
    });
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ accepted: 1, discarded: 2 });
    expect(await cuenta("radar_cve_hits", "package = 'ajeno'")).toBe(0);
    expect(await cuenta("radar_cve_hits", "version = '9.9.9'")).toBe(0);
  });

  it("B23: si ningún hit corresponde → 422 no_matching_packages con el mensaje del diseño", async () => {
    const id = await corridaConProyecto();
    const res = await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-cccc", { package: "ajeno" })], vulns: [vuln("GHSA-aaaa-bbbb-cccc")] } });
    expect(res.status).toBe(422);
    const e = await errorDe(res);
    expect(e.code).toBe("no_matching_packages");
    expect(e.message).toBe("Ningún hit corresponde a paquetes de esta corrida.");
  });

  it("un paquete del mismo nombre en otro ecosistema no cuenta (el reparto compara ecosistema, nombre y versión)", async () => {
    const id = await corridaConProyecto();
    const res = await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-cccc", { ecosystem: "PyPI" })], vulns: [vuln("GHSA-aaaa-bbbb-cccc")] } });
    expect(res.status).toBe(422);
  });

  it("versión null o vacía equivale a la versión desconocida y se guarda como ''", async () => {
    const id = await corridaConProyecto();
    const res = await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-cccc", { package: "sinver", version: null })], vulns: [vuln("GHSA-aaaa-bbbb-cccc")] } });
    expect(res.status).toBe(200);
    expect((await json(res)).accepted).toBe(1);
    expect(await cuenta("radar_cve_hits", "package = 'sinver' AND version = ''")).toBe(1);
  });

  it("el mismo hit dos veces no duplica filas (clave primaria) ni falla", async () => {
    const id = await corridaConProyecto();
    const body = { hits: [hit("GHSA-aaaa-bbbb-cccc")], vulns: [vuln("GHSA-aaaa-bbbb-cccc")] };
    expect((await interno(`runs/${id}/cve`, { body })).status).toBe(200);
    expect((await interno(`runs/${id}/cve`, { body })).status).toBe(200);
    expect(await cuenta("radar_cve_hits")).toBe(1);
  });

  it("B24 / S3: U+202E en summary descarta el summary y el hit se queda; también un control y los bidi U+2066–U+2069", async () => {
    const id = await corridaConProyecto();
    const malos = ["Hola \u202Eevil", "tab\u0007bell", "aislado \u2066x\u2069"];
    for (let i = 0; i < malos.length; i++) {
      const vid = `GHSA-aaaa-bbbb-ccc${i}`;
      const res = await interno(`runs/${id}/cve`, { body: { hits: [hit(vid)], vulns: [vuln(vid, { summary: malos[i] })] } });
      expect(res.status, malos[i]).toBe(200);
      expect((await json(res)).accepted).toBe(1);
      expect((await DB.prepare("SELECT summary FROM osv_vulns WHERE id = ?1").bind(vid).first<{ summary: string | null }>())!.summary).toBeNull();
    }
    expect(await cuenta("radar_cve_hits")).toBe(3);
  });

  it("summary de 500 caracteres se guarda; de 501, se descarta (el hit se queda)", async () => {
    const id = await corridaConProyecto();
    await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-0500")], vulns: [vuln("GHSA-aaaa-bbbb-0500", { summary: "a".repeat(500) })] } });
    await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-0501")], vulns: [vuln("GHSA-aaaa-bbbb-0501", { summary: "a".repeat(501) })] } });
    expect((await DB.prepare("SELECT summary FROM osv_vulns WHERE id = 'GHSA-aaaa-bbbb-0500'").first<{ summary: string }>())!.summary).toHaveLength(500);
    expect((await DB.prepare("SELECT summary FROM osv_vulns WHERE id = 'GHSA-aaaa-bbbb-0501'").first<{ summary: string | null }>())!.summary).toBeNull();
    expect(await cuenta("radar_cve_hits")).toBe(2);
  });

  it("S3: un vuln_id con «/», «..», espacios o más de 64 caracteres → 422; nada se guarda", async () => {
    const id = await corridaConProyecto();
    for (const malo of ["GHSA/../x", "../etc", "a b", "-empieza-con-guion", "x".repeat(65), "", "id\nnuevo"]) {
      const res = await interno(`runs/${id}/cve`, { body: { hits: [hit(malo)], vulns: [vuln(malo)] } });
      expect(res.status, JSON.stringify(malo)).toBe(422);
    }
    expect(await cuenta("radar_cve_hits")).toBe(0);
    expect(await cuenta("osv_vulns")).toBe(0);
  });

  it("vuln_id de 64 caracteres válido se acepta (borde del patrón)", async () => {
    const id = await corridaConProyecto();
    const largo = "A" + "b".repeat(63);
    const res = await interno(`runs/${id}/cve`, { body: { hits: [hit(largo)], vulns: [vuln(largo)] } });
    expect(res.status).toBe(200);
  });

  it("un alias inválido o más de 20 alias → 422; 20 alias exactos se aceptan", async () => {
    const id = await corridaConProyecto();
    const alias = (n: number) => Array.from({ length: n }, (_, i) => `CVE-2026-${1000 + i}`);
    expect((await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-cccc")], vulns: [vuln("GHSA-aaaa-bbbb-cccc", { aliases: ["CVE/../1"] })] } })).status).toBe(422);
    expect((await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-cccc")], vulns: [vuln("GHSA-aaaa-bbbb-cccc", { aliases: alias(21) })] } })).status).toBe(422);
    expect((await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-cccc")], vulns: [vuln("GHSA-aaaa-bbbb-cccc", { aliases: alias(20) })] } })).status).toBe(200);
  });

  it("claves desconocidas (en el cuerpo, en un hit o en una vuln) y un project_id → 422", async () => {
    const id = await corridaConProyecto();
    const base = { hits: [hit("GHSA-aaaa-bbbb-cccc")], vulns: [vuln("GHSA-aaaa-bbbb-cccc")] };
    const casos: unknown[] = [
      { ...base, extra: 1 },
      { ...base, project_id: "p_aaaaaaaaaaaaaaaa" },
      { ...base, hits: [hit("GHSA-aaaa-bbbb-cccc", { project_id: "p_aaaaaaaaaaaaaaaa" })] },
      { ...base, vulns: [vuln("GHSA-aaaa-bbbb-cccc", { url: "https://x" })] },
    ];
    for (const body of casos) expect((await interno(`runs/${id}/cve`, { body })).status, JSON.stringify(body).slice(0, 60)).toBe(422);
  });

  it("published o modified que no son ISO 8601 → 422", async () => {
    const id = await corridaConProyecto();
    for (const extra of [{ published: "ayer" }, { modified: "2026-13-45" }, { published: 12345 }]) {
      const res = await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-cccc")], vulns: [vuln("GHSA-aaaa-bbbb-cccc", extra)] } });
      expect(res.status, JSON.stringify(extra)).toBe(422);
    }
  });

  it("A12: 100 hits pasan; 101 → 422 (se envía en trozos de hasta 100)", async () => {
    const id = await corridaConProyecto();
    const mk = (n: number) => Array.from({ length: n }, (_, i) => `GHSA-lote-0000-${String(i).padStart(4, "0")}`);
    const ids100 = mk(100);
    const ok = await interno(`runs/${id}/cve`, { body: { hits: ids100.map((x) => hit(x)), vulns: ids100.map((x) => vuln(x)) } });
    expect(ok.status).toBe(200);
    expect((await json(ok)).accepted).toBe(100);
    const ids101 = mk(101);
    const mal = await interno(`runs/${id}/cve`, { body: { hits: ids101.map((x) => hit(x)), vulns: ids101.map((x) => vuln(x)) } });
    expect(mal.status).toBe(422);
  });

  it("un cuerpo de más de 256 KiB se rechaza (413 o 422)", async () => {
    const id = await corridaConProyecto();
    const gordo = JSON.stringify({ hits: [hit("GHSA-aaaa-bbbb-cccc")], vulns: [vuln("GHSA-aaaa-bbbb-cccc")], relleno: "x".repeat(262_144) });
    const res = await interno(`runs/${id}/cve`, { body: gordo });
    expect([413, 422]).toContain(res.status);
  });

  it("run_closed: una corrida terminada no acepta más hits (409 con el mensaje del diseño); una corrida inexistente da 404", async () => {
    const id = await corridaConProyecto();
    await interno(`runs/${id}/finish`, { body: { status: "ok", osv_queries: 1 } });
    const res = await interno(`runs/${id}/cve`, { body: { hits: [hit("GHSA-aaaa-bbbb-cccc")], vulns: [vuln("GHSA-aaaa-bbbb-cccc")] } });
    expect(res.status).toBe(409);
    const e = await errorDe(res);
    expect(e.code).toBe("run_closed");
    expect(e.message).toBe("La corrida ya terminó.");
    expect((await interno(`runs/999999/cve`, { body: { hits: [], vulns: [] } })).status).toBe(404);
  });
});

describe("POST /runs/:id/finish y A13 (§1.9)", () => {
  it("cve ok: cierra la corrida, guarda osv_queries y deja costo y tokens en 0 (A13)", async () => {
    const id = await corridaConProyecto();
    const res = await interno(`runs/${id}/finish`, { body: { status: "ok", osv_queries: 7 } });
    expect(res.status).toBe(200);
    const f = await DB.prepare("SELECT * FROM radar_runs WHERE id = ?1").bind(id).first<Record<string, unknown>>();
    expect(f).toMatchObject({ status: "ok", osv_queries: 7, cost_usd_micros: 0, input_tokens: 0, output_tokens: 0, web_searches: 0, stopped_by_cap: 0 });
    expect(f!["finished_at"]).toBe(AHORA.toISOString());
  });

  it("failed guarda el error corto; status inválido → 422; segundo finish → 409 run_closed", async () => {
    const id = await corridaConProyecto();
    expect((await interno(`runs/${id}/finish`, { body: { status: "raro" } })).status).toBe(422);
    expect((await interno(`runs/${id}/finish`, { body: { status: "failed", error: "OSV respondió 500" } })).status).toBe(200);
    expect((await DB.prepare("SELECT error FROM radar_runs WHERE id = ?1").bind(id).first<{ error: string }>())!.error).toBe("OSV respondió 500");
    const otra = await interno(`runs/${id}/finish`, { body: { status: "ok" } });
    expect(otra.status).toBe(409);
    expect((await errorDe(otra)).code).toBe("run_closed");
  });

  it("stopped_budget marca stopped_by_cap = 1 (§2.3: el workflow termina así cuando no hay presupuesto)", async () => {
    const run = await crearCorrida("news");
    expect((await interno(`runs/${run}/finish`, { body: { status: "stopped_budget" } })).status).toBe(200);
    expect(await DB.prepare("SELECT status, stopped_by_cap FROM radar_runs WHERE id = ?1").bind(run).first()).toMatchObject({ status: "stopped_budget", stopped_by_cap: 1 });
  });

  it("finish cobra completas las reservas abiertas de la corrida (§2.3)", async () => {
    const run = await crearCorrida("news");
    await fijarGasto(0, SEMANA, 2_000_000, MONTO_RESERVA);
    await DB.prepare("INSERT INTO radar_reservations (run_id, week, amount, created_at) VALUES (?1, ?2, ?3, ?4)").bind(run, SEMANA, MONTO_RESERVA, AHORA.toISOString()).run();
    await interno(`runs/${run}/finish`, { body: { status: "failed", error: "murió" } });
    expect(await presupuesto()).toMatchObject({ spent_micros: MONTO_RESERVA, reserved_micros: 0 });
  });

  it("un error de más de 500 caracteres no se guarda entero (≤ 500) o se rechaza con 422", async () => {
    const id = await corridaConProyecto();
    const res = await interno(`runs/${id}/finish`, { body: { status: "failed", error: "e".repeat(900) } });
    if (res.status === 200) {
      const f = await DB.prepare("SELECT error FROM radar_runs WHERE id = ?1").bind(id).first<{ error: string }>();
      expect(f!.error.length).toBeLessThanOrEqual(500);
    } else {
      expect(res.status).toBe(422);
    }
  });
});

describe("A10 / B2 / B3: purga a las 8 semanas, en POST /runs y en finish (§1.10)", () => {
  async function sembrar() {
    const { userId } = await usuarioConSesion(1, "ana");
    const P = await proyectoRadar(userId, { deps: [dep("left-pad", "1.3.0")] });
    const vieja = await crearCorrida("cve", { status: "ok", week: "2026-W42", startedAt: semanasAtras(9), finishedAt: semanasAtras(9) });
    const reciente = await crearCorrida("cve", { status: "ok", week: "2026-W49", startedAt: semanasAtras(1), finishedAt: semanasAtras(1) });
    const ins = (run: number, vid: string) =>
      DB.prepare("INSERT INTO radar_cve_hits (run_id, ecosystem, package, version, vuln_id) VALUES (?1, 'npm', 'left-pad', '1.3.0', ?2)").bind(run, vid).run();
    await ins(vieja, "GHSA-vieja");
    await ins(reciente, "GHSA-nueva");
    for (const v of ["GHSA-vieja", "GHSA-nueva", "GHSA-huerfana"]) {
      await DB.prepare("INSERT INTO osv_vulns (id, aliases, fetched_at) VALUES (?1, '[]', ?2)").bind(v, AHORA.toISOString()).run();
    }
    for (const [w, h] of [["2026-W42", "a".repeat(64)], ["2026-W49", "b".repeat(64)]] as const) {
      await DB.prepare("INSERT INTO radar_topic_usage (user_id, week, topic_hash, status, project_id) VALUES (?1, ?2, ?3, 'queued', ?4)").bind(userId, w, h, P.id).run();
    }
    for (const [run, hace] of [[vieja, 9], [reciente, 1]] as const) {
      await DB.prepare("INSERT INTO radar_reservations (run_id, week, amount, created_at, settled_at) VALUES (?1, 'x', 5, ?2, ?2)").bind(run, semanasAtras(hace).toISOString()).run();
    }
    return { vieja, reciente };
  }

  async function comprobar(vieja: number, reciente: number) {
    expect(await cuenta("radar_runs", `id = ${vieja}`)).toBe(0); // corrida de 9 semanas fuera
    expect(await cuenta("radar_runs", `id = ${reciente}`)).toBe(1); // de 1 semana se queda
    expect(await cuenta("radar_cve_hits", "vuln_id = 'GHSA-vieja'")).toBe(0); // cascada
    expect(await cuenta("radar_cve_hits", "vuln_id = 'GHSA-nueva'")).toBe(1);
    expect(await cuenta("osv_vulns", "id = 'GHSA-vieja'")).toBe(0); // osv_vulns sin hits
    expect(await cuenta("osv_vulns", "id = 'GHSA-huerfana'")).toBe(0);
    expect(await cuenta("osv_vulns", "id = 'GHSA-nueva'")).toBe(1);
    expect(await cuenta("radar_topic_usage", "week = '2026-W42'")).toBe(0);
    expect(await cuenta("radar_topic_usage", "week = '2026-W49'")).toBe(1);
    expect(await cuenta("radar_reservations", `run_id = ${reciente}`)).toBe(1);
  }

  it("POST /runs purga lo de más de 8 semanas y conserva lo reciente", async () => {
    const { vieja, reciente } = await sembrar();
    expect((await interno("runs", { body: { kind: "cve", force: true } })).status).toBe(201);
    await comprobar(vieja, reciente);
  });

  it("finish también purga", async () => {
    const { vieja, reciente } = await sembrar();
    const run = await crearCorrida("cve", { status: "running" });
    expect((await interno(`runs/${run}/finish`, { body: { status: "ok", osv_queries: 0 } })).status).toBe(200);
    await comprobar(vieja, reciente);
  });
});
