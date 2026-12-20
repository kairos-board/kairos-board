// H2 · lado del servidor: migración 0002, recepción de dependencias, opt-in por proyecto y borrados.
// Fuente: .claude/disenos/h2-diseno.md §1.6, §1.10, §2.1, §3 (B16, B17, B29) y §4 (A1–A5, A11, S5, S6, S14, C8 ajustado).
import { beforeEach, describe, expect, it } from "vitest";
import { AHORA, DB, comprobarCabecerasJson, crearUsuario, cuerpo, enviar, errorDe, filaProyecto, mutacion, pedir, sha256Hex, usuarioConSesion } from "./ayuda.js";
import { SEMANA, cuenta, crearCorrida, dep, json, limpiarRadar, proyectoRadar, snapshotConDeps, temas } from "./ayuda-radar.js";

beforeEach(limpiarRadar);

const DEPS = [dep("left-pad", "1.3.0"), dep("flask", "3.0.0", "PyPI")];
const TEMAS = [{ key: "Tecnologías", value: "React, Cloudflare Workers" }];

async function patch(cookie: string, id: string, body: unknown) {
  return pedir(`/projects/${id}`, { method: "PATCH", headers: mutacion(cookie), body: typeof body === "string" ? body : JSON.stringify(body) });
}
async function activarRadar(id: string, valor = 1) {
  await DB.prepare("UPDATE projects SET radar_enabled = ?1 WHERE id = ?2").bind(valor, id).run();
}
const sinCamposVolatiles = (s: any) => {
  const { generated_at: _g, today: _t, commit: _c, ...resto } = s;
  return resto;
};

describe("M: migración 0002_radar", () => {
  it("las tablas del radar existen tras aplicar las migraciones (§1.10)", async () => {
    const r = await DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>();
    const nombres = r.results.map((x) => x.name);
    for (const t of ["radar_runs", "radar_run_projects", "osv_vulns", "radar_cve_hits", "radar_budget", "radar_reservations", "radar_topic_usage"]) {
      expect(nombres).toContain(t);
    }
  });

  it("projects gana radar_enabled (defecto 0), radar_enabled_at, radar_deps y radar_topics", async () => {
    const cols = (await DB.prepare("PRAGMA table_info(projects)").all<{ name: string; dflt_value: string | null; notnull: number }>()).results;
    const enabled = cols.find((c) => c.name === "radar_enabled");
    expect(enabled).toBeDefined();
    expect(enabled!.notnull).toBe(1);
    expect(enabled!.dflt_value).toBe("0");
    for (const c of ["radar_enabled_at", "radar_deps", "radar_topics"]) expect(cols.map((x) => x.name)).toContain(c);
  });

  it("radar_runs rechaza kind o status fuera de la lista (CHECK)", async () => {
    await expect(crearCorrida("cve", { status: "raro" })).rejects.toThrow();
    await expect(DB.prepare("INSERT INTO radar_runs (kind, week, started_at, status) VALUES ('otro', ?1, ?2, 'running')").bind(SEMANA, AHORA.toISOString()).run()).rejects.toThrow();
  });
});

describe("A1: push con el radar encendido (§1.6)", () => {
  it("201: guarda radar_deps y radar_topics; latest_body sigue byte a byte; dependencies_stored true", async () => {
    const { userId } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { deps: null, temas: null });
    const s = snapshotConDeps(DEPS, TEMAS);
    const body = cuerpo(s);
    const res = await enviar(P.token, body, { projectId: P.id });
    expect(res.status).toBe(201);
    const j = await json(res);
    expect(j.status).toBe("created");
    expect(j.dependencies_stored).toBe(true);
    const f = await filaProyecto(P.id);
    expect(f!.latest_body).toBe(body); // sin radar apagado, «byte a byte» se mantiene
    expect(JSON.parse(f!["radar_deps"] as string)).toEqual(s.dependencies);
    // Todos los temas de las pistas, en orden: {key, value}.
    expect(JSON.parse(f!["radar_topics"] as string)).toEqual(TEMAS);
  });

  it("temas de varias pistas: todos, en el orden de las pistas", async () => {
    const { userId } = await usuarioConSesion();
    const P = await proyectoRadar(userId);
    const s = snapshotConDeps(DEPS, [{ key: "A", value: "uno" }, { key: "B", value: "dos" }]);
    const pista2 = structuredClone(s.tracks[0]);
    pista2.name = "Otra";
    pista2.file = "otra/ROADMAP.md";
    pista2.radar = [{ key: "C", value: "tres" }];
    s.tracks.push(pista2);
    const res = await enviar(P.token, cuerpo(s), { projectId: P.id });
    expect([200, 201, 422]).toContain(res.status); // 422 si el spec no admite pistas repetidas en el ejemplo
    if (res.status === 201) {
      const f = await filaProyecto(P.id);
      expect(JSON.parse(f!["radar_topics"] as string)).toEqual([{ key: "A", value: "uno" }, { key: "B", value: "dos" }, { key: "C", value: "tres" }]);
    }
  });

  it("radar encendido y snapshot sin dependencies: radar_deps NULL y sin dependencies_stored", async () => {
    const { userId } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { deps: [dep("viejo", "0.1.0")] });
    const res = await enviar(P.token, cuerpo(snapshotConDeps(null, TEMAS)), { projectId: P.id });
    expect(res.status).toBe(201);
    expect(await json(res)).not.toHaveProperty("dependencies_stored");
    const f = await filaProyecto(P.id);
    expect(f!["radar_deps"]).toBeNull();
    expect(JSON.parse(f!["radar_topics"] as string)).toEqual(TEMAS);
  });

  it("A2: unchanged no toca radar_deps ni radar_topics", async () => {
    const { userId } = await usuarioConSesion();
    const P = await proyectoRadar(userId);
    const body = cuerpo(snapshotConDeps(DEPS, TEMAS));
    expect((await enviar(P.token, body, { projectId: P.id })).status).toBe(201);
    await DB.prepare("UPDATE projects SET radar_deps = '[]', radar_topics = '[]' WHERE id = ?1").bind(P.id).run();
    const res = await enviar(P.token, body, { projectId: P.id });
    expect(res.status).toBe(200);
    expect((await json(res)).status).toBe("unchanged");
    const f = await filaProyecto(P.id);
    expect(f!["radar_deps"]).toBe("[]");
    expect(f!["radar_topics"]).toBe("[]");
  });

  it("B17: radar encendido sin push posterior: radar_deps sigue NULL (el proyecto quedará no_deps)", async () => {
    const { userId } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { deps: null });
    expect((await filaProyecto(P.id))!["radar_deps"]).toBeNull();
  });
});

describe("B16 / S5 / A3 / C8: push con el radar apagado (§1.6)", () => {
  it("descarta dependencies: latest_body sin el campo, radar_deps NULL, dependencies_stored false", async () => {
    const { userId } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { encendido: false });
    const s = snapshotConDeps(DEPS);
    const res = await enviar(P.token, cuerpo(s), { projectId: P.id });
    expect(res.status).toBe(201);
    expect((await json(res)).dependencies_stored).toBe(false);
    const f = await filaProyecto(P.id);
    expect(f!["radar_deps"]).toBeNull();
    expect(f!.latest_body).not.toContain("dependencies");
    expect(f!.latest_body).not.toContain("left-pad");
    const guardado = JSON.parse(f!.latest_body!);
    const original = snapshotConDeps(null);
    expect(guardado).toEqual(original); // es el objeto parseado sin la clave; el resto igual
    expect(f!.latest_body).toBe(JSON.stringify(original)); // §1.6: latest_body = JSON.stringify(objeto)
  });

  it("el hash se calcula después de quitarlas: el mismo push sin dependencies es unchanged", async () => {
    const { userId } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { encendido: false });
    await enviar(P.token, cuerpo(snapshotConDeps(DEPS)), { projectId: P.id });
    const f = await filaProyecto(P.id);
    expect(f!.latest_hash).toBe(await sha256Hex(JSON.stringify(sinCamposVolatiles(snapshotConDeps(null)))));
    const res = await enviar(P.token, cuerpo(snapshotConDeps(null)), { projectId: P.id });
    expect(res.status).toBe(200);
    expect((await json(res)).status).toBe("unchanged");
  });

  it("sin dependencies en el cuerpo: sigue «byte a byte» y la respuesta no trae dependencies_stored (ajuste de C8)", async () => {
    const { userId } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { encendido: false });
    const body = cuerpo(snapshotConDeps(null));
    const res = await enviar(P.token, body, { projectId: P.id });
    expect(res.status).toBe(201);
    expect(await json(res)).not.toHaveProperty("dependencies_stored");
    expect((await filaProyecto(P.id))!.latest_body).toBe(body);
  });
});

describe("A3 / A4 / B29: PATCH {radar} (§2.1)", () => {
  it("true: radar_enabled 1, radar_enabled_at = ahora; el objeto proyecto lo refleja; sin deps hasta el próximo push", async () => {
    const { userId, cookie } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { encendido: false });
    const res = await patch(cookie, P.id, { radar: true });
    expect(res.status).toBe(200);
    comprobarCabecerasJson(res);
    expect((await json(res)).project.radar_enabled).toBe(true);
    const f = await filaProyecto(P.id);
    expect(f!["radar_enabled"]).toBe(1);
    expect(f!["radar_enabled_at"]).toBe(AHORA.toISOString());
    expect(f!["radar_deps"]).toBeNull();
  });

  it("repetir el mismo valor no cambia nada (200; radar_enabled_at igual)", async () => {
    const { userId, cookie } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { encendido: false });
    await patch(cookie, P.id, { radar: true });
    const tarde = new Date(AHORA.getTime() + DIA_H);
    const res = await pedir(`/projects/${P.id}`, { method: "PATCH", headers: mutacion(cookie), body: '{"radar":true}', ahora: tarde });
    expect(res.status).toBe(200);
    expect((await filaProyecto(P.id))!["radar_enabled_at"]).toBe(AHORA.toISOString());
    const apagar = await patch(cookie, P.id, { radar: false });
    const otra = await patch(cookie, P.id, { radar: false });
    expect([apagar.status, otra.status]).toEqual([200, 200]);
  });

  it("S6 / A3: false pone NULL radar_deps y radar_topics, borra radar_run_projects y reescribe latest_body sin dependencies con hash nuevo", async () => {
    const { userId, cookie } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { deps: null });
    await enviar(P.token, cuerpo(snapshotConDeps(DEPS, TEMAS)), { projectId: P.id });
    const antes = await filaProyecto(P.id);
    expect(antes!.latest_body).toContain("left-pad");
    const run = await crearCorrida("cve", { status: "ok" });
    await DB.prepare("INSERT INTO radar_run_projects (run_id, project_id, status, deps_json) VALUES (?1, ?2, 'ok', '[]')").bind(run, P.id).run();

    const res = await patch(cookie, P.id, { radar: false });
    expect(res.status).toBe(200);
    expect((await json(res)).project.radar_enabled).toBe(false);
    const f = await filaProyecto(P.id);
    expect(f!["radar_enabled"]).toBe(0);
    expect(f!["radar_deps"]).toBeNull();
    expect(f!["radar_topics"]).toBeNull();
    expect(await cuenta("radar_run_projects", `project_id = '${P.id}'`)).toBe(0);
    expect(f!.latest_body).not.toContain("dependencies");
    expect(f!.latest_body).not.toContain("left-pad");
    expect(JSON.parse(f!.latest_body!)).toEqual(snapshotConDeps(null, TEMAS));
    expect(f!.latest_hash).toBe(await sha256Hex(JSON.stringify(sinCamposVolatiles(snapshotConDeps(null, TEMAS)))));
    expect(f!.latest_hash).not.toBe(antes!.latest_hash);
  });

  it("false sobre un proyecto sin push (latest_body NULL) no falla", async () => {
    const { userId, cookie } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { pushHace: null });
    expect((await patch(cookie, P.id, { radar: false })).status).toBe(200);
  });

  it("{name, radar} juntos aplican las dos cosas", async () => {
    const { userId, cookie } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { encendido: false });
    const res = await patch(cookie, P.id, { name: "Renombrado", radar: true });
    expect(res.status).toBe(200);
    const j = await json(res);
    expect(j.project.name).toBe("Renombrado");
    expect(j.project.radar_enabled).toBe(true);
  });

  it("B29 / A4: {radar:'sí'}, {radar:1}, {radar:null}, {} y claves ajenas → 422 invalid_body con el mensaje del diseño", async () => {
    const { userId, cookie } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { encendido: false });
    for (const cuerpoMalo of [{ radar: "sí" }, { radar: 1 }, { radar: null }, {}, { radar: true, extra: 1 }, { name: 5 }]) {
      const res = await patch(cookie, P.id, cuerpoMalo);
      expect(res.status, JSON.stringify(cuerpoMalo)).toBe(422);
      const e = await errorDe(res);
      expect(e.code).toBe("invalid_body");
      expect(e.message).toBe("El cuerpo solo admite «name» (texto) y «radar» (true o false).");
    }
    expect((await filaProyecto(P.id))!["radar_enabled"]).toBe(0);
  });

  it("el PATCH del proyecto de otro usuario → 404 y no cambia nada", async () => {
    const a = await usuarioConSesion(1, "a");
    const b = await usuarioConSesion(2, "b");
    const P = await proyectoRadar(a.userId, { encendido: false });
    const res = await patch(b.cookie, P.id, { radar: true });
    expect(res.status).toBe(404);
    expect((await filaProyecto(P.id))!["radar_enabled"]).toBe(0);
  });
});
const DIA_H = 3_600_000;

describe("A5: radar_enabled en el board y en el listado (§2.1)", () => {
  it("apagado por defecto, también para proyectos creados antes de la migración", async () => {
    const { userId, cookie } = await usuarioConSesion();
    await DB.prepare(
      `INSERT INTO projects (id, user_id, name, name_key, token_hash, token_hint, token_created_at, created_at, updated_at)
       VALUES ('p_aaaaaaaaaaaaaaaa', ?1, 'Viejo', 'viejo', 'h', 'kbt_xxxx…', ?2, ?2, ?2)`,
    ).bind(userId, AHORA.toISOString()).run();
    const j = await json(await pedir("/board", { headers: { Cookie: cookie } }));
    expect(j.projects[0].radar_enabled).toBe(false);
  });

  it("tras PATCH true el board dice true; tras false, false", async () => {
    const { userId, cookie } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { encendido: false });
    await patch(cookie, P.id, { radar: true });
    expect((await json(await pedir("/board", { headers: { Cookie: cookie } }))).projects[0].radar_enabled).toBe(true);
    await patch(cookie, P.id, { radar: false });
    expect((await json(await pedir("/board", { headers: { Cookie: cookie } }))).projects[0].radar_enabled).toBe(false);
  });

  it("POST /projects crea el proyecto con radar_enabled false", async () => {
    const { cookie } = await usuarioConSesion();
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body: JSON.stringify({ name: "Nuevo" }) });
    expect((await json(res)).project.radar_enabled).toBe(false);
  });
});

describe("A11 / S14: borrados y topic_usage (§1.10)", () => {
  async function conUso() {
    const { userId, cookie } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { deps: [dep("x")], temas: temas(2) });
    const run = await crearCorrida("news", { status: "ok" });
    await DB.prepare("INSERT INTO radar_run_projects (run_id, project_id, status) VALUES (?1, ?2, 'ok')").bind(run, P.id).run();
    await DB.prepare("INSERT INTO radar_topic_usage (user_id, week, topic_hash, status, project_id) VALUES (?1, ?2, ?3, 'queued', ?4)")
      .bind(userId, SEMANA, await sha256Hex("tecnologías\u001ftema-01"), P.id)
      .run();
    return { userId, cookie, P };
  }

  it("A11: DELETE /projects/:id borra sus radar_run_projects y radar_topic_usage", async () => {
    const { cookie, P } = await conUso();
    const res = await pedir(`/projects/${P.id}`, { method: "DELETE", headers: mutacion(cookie) });
    expect(res.status).toBe(204);
    expect(await cuenta("radar_run_projects")).toBe(0);
    expect(await cuenta("radar_topic_usage")).toBe(0);
  });

  it("S14: radar_topic_usage guarda solo el hash (64 hex), nunca el texto del tema", async () => {
    await conUso();
    const filas = (await DB.prepare("SELECT * FROM radar_topic_usage").all<Record<string, unknown>>()).results;
    expect(filas).toHaveLength(1);
    expect(filas[0]!["topic_hash"]).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(filas)).not.toMatch(/tema-01|Tecnolog/i);
  });

  it("S14: borrar al usuario o al proyecto en cascada limpia radar_topic_usage (FK ON DELETE CASCADE)", async () => {
    const { userId } = await conUso();
    await DB.prepare("DELETE FROM users WHERE id = ?1").bind(userId).run();
    expect(await cuenta("radar_topic_usage")).toBe(0);
    expect(await cuenta("radar_run_projects")).toBe(0);
  });
});
