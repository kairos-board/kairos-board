// Proyectos, board, historial y rutas (diseño h1-api.md §4.1–§4.4 y casos P1–P16, B1–B7, X1–X2 de §9.3).
// Aplica h1-api-seguridad.md: H1-2/P11 reforzada (project_days de A intactas), H1-4 (Origin en toda mutación,
// ningún GET cambia estado) y H1-5 (CSP y CORP en todas las respuestas).
import { beforeEach, describe, expect, it } from "vitest";
import {
  AHORA,
  DB,
  ID_RE,
  ORIGEN,
  TOKEN_RE,
  cabecerasAccessControl,
  comprobarCabecerasJson,
  crearProyecto,
  cuerpo,
  diasDe,
  enviar,
  entorno,
  errorDe,
  filaProyecto,
  limpiar,
  mutacion,
  pedir,
  sha256Hex,
  snapshotS,
  usuarioConSesion,
} from "./ayuda.js";

beforeEach(limpiar);

const CLAVES_PROYECTO = [
  "created_at",
  "id",
  "last_seen_at",
  "latest_received_at",
  "name",
  "radar_enabled",
  "snapshot",
  "token_created_at",
  "token_hint",
].sort();

async function crearPorApi(cookie: string, nombre: string, ahora: Date = AHORA): Promise<Response> {
  return pedir("/projects", { method: "POST", headers: mutacion(cookie), body: JSON.stringify({ name: nombre }), ahora });
}

async function cuentaProyectos(): Promise<number> {
  return (await DB.prepare("SELECT COUNT(*) AS n FROM projects").first<{ n: number }>())!.n;
}

describe("P1–P9: crear proyectos (§4.3)", () => {
  it("P1: POST /projects {name: Demo} → 201 con token de un solo uso, pista y setup; en D1 solo el sha256", async () => {
    const { cookie } = await usuarioConSesion();
    const res = await crearPorApi(cookie, "Demo");
    expect(res.status).toBe(201);
    comprobarCabecerasJson(res);
    const j = (await res.json()) as { project: Record<string, unknown>; token: string; setup: Record<string, unknown> };
    expect(j.token).toMatch(TOKEN_RE);
    expect(j.project["id"]).toMatch(ID_RE);
    expect(Object.keys(j.project).sort()).toEqual(CLAVES_PROYECTO);
    expect(j.project).toMatchObject({
      name: "Demo",
      created_at: AHORA.toISOString(),
      token_created_at: AHORA.toISOString(),
      token_hint: `kbt_${j.token.slice(4, 8)}…`,
      latest_received_at: null,
      last_seen_at: null,
      snapshot: null,
    });
    expect(j.setup).toEqual({ server: `${ORIGEN}/api`, project_id: j.project["id"] });
    const fila = await filaProyecto(j.project["id"] as string);
    expect(fila!.token_hash).toBe(await sha256Hex(j.token));
    expect(fila!.name).toBe("Demo");
    expect(fila!["name_key"]).toBe("demo");
    expect(JSON.stringify(fila)).not.toContain(j.token);
  });

  it.each([
    ["solo espacios", "  "],
    ["vacío", ""],
    ["101 caracteres", "a".repeat(101)],
    ["con U+0007", "Demo\u0007"],
    ["con U+202E", "Demo‮"],
    ["con U+2066", "⁦Demo"],
    ["con U+0085", "Demo\u0085"],
  ])("P2: nombre %s → 422 invalid_name", async (_n, nombre) => {
    const { cookie } = await usuarioConSesion();
    const res = await crearPorApi(cookie, nombre);
    expect(res.status).toBe(422);
    expect(await errorDe(res)).toEqual({
      code: "invalid_name",
      message: "El nombre debe tener de 1 a 100 caracteres, sin caracteres de control.",
    });
    expect(await cuentaProyectos()).toBe(0);
  });

  it("P3: {name: Ñandú 🚀} → 201 (Unicode)", async () => {
    const { cookie } = await usuarioConSesion();
    const res = await crearPorApi(cookie, "Ñandú 🚀");
    expect(res.status).toBe(201);
    expect(((await res.json()) as { project: { name: string } }).project.name).toBe("Ñandú 🚀");
  });

  it("100 puntos de código con emojis (más de 100 unidades UTF-16) → 201", async () => {
    const { cookie } = await usuarioConSesion();
    expect((await crearPorApi(cookie, "🚀".repeat(100))).status).toBe(201);
  });

  it("P4: {name: «demo »} cuando existe «Demo» → 409 duplicate_name (unicidad por name_key)", async () => {
    const { cookie } = await usuarioConSesion();
    expect((await crearPorApi(cookie, "Demo")).status).toBe(201);
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body: '{"name":"demo "}' });
    expect(res.status).toBe(409);
    const e = await errorDe(res);
    expect(e.code).toBe("duplicate_name");
    expect(e.message.startsWith("Ya tienes un proyecto llamado «")).toBe(true);
    expect(await cuentaProyectos()).toBe(1);
  });

  it("dos usuarios pueden tener proyectos con el mismo nombre", async () => {
    const a = await usuarioConSesion(1, "a");
    const b = await usuarioConSesion(2, "b");
    expect((await crearPorApi(a.cookie, "Demo")).status).toBe(201);
    expect((await crearPorApi(b.cookie, "Demo")).status).toBe(201);
  });

  it.each([
    ["clave desconocida", '{"name":"Demo","color":"red"}'],
    ["name no es texto", '{"name":5}'],
    ["sin name", "{}"],
    ["no es objeto", '["Demo"]'],
  ])("P5: cuerpo con %s → 422 invalid_body", async (_n, body) => {
    const { cookie } = await usuarioConSesion();
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body });
    expect(res.status).toBe(422);
    const e = await errorDe(res);
    expect(e.code).toBe("invalid_body");
    expect(e.message).toBe("El cuerpo solo admite «name» (texto).");
    expect(await cuentaProyectos()).toBe(0);
  });

  it("cuerpo que no es JSON → 400 invalid_json", async () => {
    const { cookie } = await usuarioConSesion();
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body: "{" });
    expect(res.status).toBe(400);
    expect((await errorDe(res)).code).toBe("invalid_json");
  });

  it("P6: el proyecto 21 → 409 project_limit", async () => {
    const { cookie, userId } = await usuarioConSesion();
    for (let i = 0; i < 20; i++) await crearProyecto(userId, { nombre: `P${i}` });
    const res = await crearPorApi(cookie, "El 21");
    expect(res.status).toBe(409);
    expect(await errorDe(res)).toEqual({ code: "project_limit", message: "Llegaste al máximo de 20 proyectos." });
    expect(await cuentaProyectos()).toBe(20);
  });

  it.each([["sin Origin", null], ["con Origin ajeno", "https://evil.example"], ["con Origin null", "null"]])(
    "P7: POST /projects %s → 403 bad_origin y nada creado",
    async (_n, origen) => {
      const { cookie } = await usuarioConSesion();
      const headers: Record<string, string> = { Cookie: cookie, "Content-Type": "application/json" };
      if (origen !== null) headers["Origin"] = origen;
      const res = await pedir("/projects", { method: "POST", headers, body: '{"name":"Demo"}' });
      expect(res.status).toBe(403);
      expect((await errorDe(res)).code).toBe("bad_origin");
      expect(await cuentaProyectos()).toBe(0);
    },
  );

  it("P8: Content-Type text/plain → 415", async () => {
    const { cookie } = await usuarioConSesion();
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie, { "Content-Type": "text/plain" }), body: '{"name":"Demo"}' });
    expect(res.status).toBe(415);
    expect(await cuentaProyectos()).toBe(0);
  });

  it("P9: cuerpo de 4097 bytes → 413", async () => {
    const { cookie } = await usuarioConSesion();
    const base = '{"name":"Demo"}';
    const body = base + " ".repeat(4097 - base.length);
    expect(new TextEncoder().encode(body).length).toBe(4097);
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body });
    expect(res.status).toBe(413);
    expect(await cuentaProyectos()).toBe(0);
  });

  it("4096 bytes exactos se aceptan", async () => {
    const { cookie } = await usuarioConSesion();
    const base = '{"name":"Demo"}';
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body: base + " ".repeat(4096 - base.length) });
    expect(res.status).toBe(201);
  });

  it("sin sesión → 401 no_session", async () => {
    const res = await pedir("/projects", { method: "POST", headers: { Origin: ORIGEN, "Content-Type": "application/json" }, body: '{"name":"Demo"}' });
    expect(res.status).toBe(401);
    expect((await errorDe(res)).code).toBe("no_session");
  });
});

describe("P10–P16: renombrar, borrar, rotar e historial", () => {
  it("P10: PATCH renombra a su propio nombre → 200 {project}", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId, { nombre: "Demo" });
    const res = await pedir(`/projects/${P.id}`, { method: "PATCH", headers: mutacion(cookie), body: '{"name":"Demo"}' });
    expect(res.status).toBe(200);
    const j = (await res.json()) as { project: Record<string, unknown> };
    expect(Object.keys(j.project).sort()).toEqual(CLAVES_PROYECTO);
    expect(j.project["name"]).toBe("Demo");
  });

  it("PATCH a otro nombre válido lo cambia; a un nombre de otro proyecto suyo → 409", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId, { nombre: "Demo" });
    await crearProyecto(userId, { nombre: "Otro" });
    const ok = await pedir(`/projects/${P.id}`, { method: "PATCH", headers: mutacion(cookie), body: '{"name":"Nuevo"}' });
    expect(ok.status).toBe(200);
    expect((await filaProyecto(P.id))!.name).toBe("Nuevo");
    const dup = await pedir(`/projects/${P.id}`, { method: "PATCH", headers: mutacion(cookie), body: '{"name":"otro"}' });
    expect(dup.status).toBe(409);
    expect((await errorDe(dup)).code).toBe("duplicate_name");
  });

  it("P11 (H1-2): B no puede PATCH, DELETE, rotar ni ver el historial de un proyecto de A → 404 en los 4; nada cambia", async () => {
    const a = await usuarioConSesion(1, "a");
    const b = await usuarioConSesion(2, "b");
    const P = await crearProyecto(a.userId, { nombre: "De A" });
    await DB.batch([
      DB.prepare("INSERT INTO project_days VALUES (?1, '2026-12-14', 40, 4, 10, ?2)").bind(P.id, AHORA.toISOString()),
      DB.prepare("INSERT INTO project_days VALUES (?1, '2026-12-15', 50, 5, 10, ?2)").bind(P.id, AHORA.toISOString()),
    ]);
    const antes = await filaProyecto(P.id);
    const diasAntes = await diasDe(P.id);
    const intentos = [
      await pedir(`/projects/${P.id}`, { method: "PATCH", headers: mutacion(b.cookie), body: '{"name":"Robado"}' }),
      await pedir(`/projects/${P.id}`, { method: "DELETE", headers: mutacion(b.cookie) }),
      await pedir(`/projects/${P.id}/token`, { method: "POST", headers: mutacion(b.cookie) }),
      await pedir(`/projects/${P.id}/history`, { headers: { Cookie: b.cookie } }),
    ];
    for (const r of intentos) {
      expect(r.status).toBe(404);
      expect((await errorDe(r)).code).toBe("not_found");
    }
    expect(await filaProyecto(P.id)).toEqual(antes);
    // P11 reforzada: todas las filas de project_days de A siguen ahí.
    expect(await diasDe(P.id)).toEqual(diasAntes);
    expect(diasAntes).toHaveLength(2);
    // El token de A sigue sirviendo.
    expect((await enviar(P.token, cuerpo())).status).toBe(201);
  });

  it("P12: DELETE → 204; 0 filas en projects y project_days de ese id; el push con su token → 401", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId, { nombre: "Demo" });
    expect((await enviar(P.token, cuerpo())).status).toBe(201);
    const res = await pedir(`/projects/${P.id}`, { method: "DELETE", headers: mutacion(cookie) });
    expect(res.status).toBe(204);
    expect(await filaProyecto(P.id)).toBeNull();
    expect(await diasDe(P.id)).toEqual([]);
    expect((await enviar(P.token, cuerpo())).status).toBe(401);
  });

  it("P13: rotar → 200 con token distinto; el viejo → 401 y el nuevo → 201", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId, { nombre: "Demo" });
    const despues = new Date(AHORA.getTime() + 3_600_000);
    const res = await pedir(`/projects/${P.id}/token`, { method: "POST", headers: mutacion(cookie), ahora: despues });
    expect(res.status).toBe(200);
    const j = (await res.json()) as { token: string; token_hint: string; token_created_at: string };
    expect(Object.keys(j).sort()).toEqual(["token", "token_created_at", "token_hint"]);
    expect(j.token).toMatch(TOKEN_RE);
    expect(j.token).not.toBe(P.token);
    expect(j.token_hint).toBe(`kbt_${j.token.slice(4, 8)}…`);
    expect(j.token_created_at).toBe(despues.toISOString());
    expect((await filaProyecto(P.id))!.token_hash).toBe(await sha256Hex(j.token));
    expect((await enviar(P.token, cuerpo())).status).toBe(401);
    expect((await enviar(j.token, cuerpo())).status).toBe(201);
  });

  it.each([["xyz"], ["p_ABCDEFGHIJKLMNOP"], ["p_abcdefghijklmno1"]])("P14: :id = %s → 404", async (id) => {
    const { cookie } = await usuarioConSesion();
    for (const r of [
      await pedir(`/projects/${id}`, { method: "PATCH", headers: mutacion(cookie), body: '{"name":"x"}' }),
      await pedir(`/projects/${id}`, { method: "DELETE", headers: mutacion(cookie) }),
      await pedir(`/projects/${id}/history`, { headers: { Cookie: cookie } }),
    ]) {
      expect(r.status).toBe(404);
      expect((await errorDe(r)).code).toBe("not_found");
    }
  });

  it("id con formato válido pero inexistente → 404", async () => {
    const { cookie } = await usuarioConSesion();
    const r = await pedir("/projects/p_abcdefghijklmnop/history", { headers: { Cookie: cookie } });
    expect(r.status).toBe(404);
  });

  it("P15: history sin pushes → {project_id, days: []}", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId);
    const res = await pedir(`/projects/${P.id}/history`, { headers: { Cookie: cookie } });
    expect(res.status).toBe(200);
    comprobarCabecerasJson(res);
    expect(await res.json()).toEqual({ project_id: P.id, days: [] });
  });

  it("P16: history con días 14, 16 y 15 → en orden 14, 15, 16, solo con day, percent y pesos", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId);
    for (const [dia, pct] of [["2026-12-14", 40], ["2026-12-16", 60], ["2026-12-15", null]] as const) {
      await DB.prepare("INSERT INTO project_days VALUES (?1, ?2, ?3, ?4, 10, ?5)")
        .bind(P.id, dia, pct, pct === null ? 0 : pct / 10, AHORA.toISOString())
        .run();
    }
    const res = await pedir(`/projects/${P.id}/history`, { headers: { Cookie: cookie } });
    expect(await res.json()).toEqual({
      project_id: P.id,
      days: [
        { day: "2026-12-14", percent: 40, weight_done: 4, weight_total: 10 },
        { day: "2026-12-15", percent: null, weight_done: 0, weight_total: 10 },
        { day: "2026-12-16", percent: 60, weight_done: 6, weight_total: 10 },
      ],
    });
  });

  it("history devuelve como máximo los últimos 400 días, en orden ascendente", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId);
    const base = Date.UTC(2025, 0, 1);
    const sentencias = [];
    for (let i = 0; i < 405; i++) {
      const dia = new Date(base + i * 86_400_000).toISOString().slice(0, 10);
      sentencias.push(DB.prepare("INSERT INTO project_days VALUES (?1, ?2, 0, 0, 1, ?3)").bind(P.id, dia, AHORA.toISOString()));
    }
    await DB.batch(sentencias);
    const j = (await (await pedir(`/projects/${P.id}/history`, { headers: { Cookie: cookie } })).json()) as { days: { day: string }[] };
    expect(j.days).toHaveLength(400);
    // Se descartan los 5 más viejos: el primero es el día 6 (2025-01-06) y el último el 405.
    expect(j.days[0]!.day).toBe("2025-01-06");
    expect(j.days[399]!.day).toBe(new Date(base + 404 * 86_400_000).toISOString().slice(0, 10));
  });

  it.each([
    ["PATCH", (id: string) => `/projects/${id}`, '{"name":"X"}'],
    ["DELETE", (id: string) => `/projects/${id}`, undefined],
    ["POST", (id: string) => `/projects/${id}/token`, undefined],
  ])("H1-4: %s sin Origin → 403 bad_origin y nada cambia", async (metodo, ruta, body) => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId, { nombre: "Demo" });
    const antes = await filaProyecto(P.id);
    const headers: Record<string, string> = { Cookie: cookie, "Content-Type": "application/json" };
    const opciones: Parameters<typeof pedir>[1] = { method: metodo, headers };
    if (body !== undefined) opciones.body = body;
    const res = await pedir(ruta(P.id), opciones);
    expect(res.status).toBe(403);
    expect((await errorDe(res)).code).toBe("bad_origin");
    expect(await filaProyecto(P.id)).toEqual(antes);
  });

  it("H1-4: GET sobre rutas de mutación → 405 con Allow; nada cambia", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId, { nombre: "Demo" });
    const antes = await filaProyecto(P.id);
    const rot = await pedir(`/projects/${P.id}/token`, { headers: { Cookie: cookie, Origin: ORIGEN } });
    expect(rot.status).toBe(405);
    expect(rot.headers.get("allow")).toBe("POST");
    const lista = await pedir("/projects", { headers: { Cookie: cookie } });
    expect(lista.status).toBe(405);
    expect(lista.headers.get("allow")).toBe("POST");
    expect(await filaProyecto(P.id)).toEqual(antes);
  });
});

describe("B1–B7: GET /api/v1/board (§4.4)", () => {
  it("B1: board sin sesión → 401 no_session", async () => {
    const res = await pedir("/board");
    expect(res.status).toBe(401);
    comprobarCabecerasJson(res);
    expect((await errorDe(res)).code).toBe("no_session");
  });

  it("B2: board con solo Bearer → 401 (C4)", async () => {
    const { userId } = await usuarioConSesion();
    const P = await crearProyecto(userId);
    const res = await pedir("/board", { headers: { Authorization: `Bearer ${P.token}` } });
    expect(res.status).toBe(401);
    expect((await errorDe(res)).code).toBe("no_session");
  });

  it("B3: board de A con proyectos de A y de B → solo los de A", async () => {
    const a = await usuarioConSesion(1, "a");
    const b = await usuarioConSesion(2, "b");
    const pa = await crearProyecto(a.userId, { nombre: "De A" });
    await crearProyecto(b.userId, { nombre: "De B" });
    const j = (await (await pedir("/board", { headers: { Cookie: a.cookie } })).json()) as { projects: { id: string }[] };
    expect(j.projects.map((p) => p.id)).toEqual([pa.id]);
  });

  it("B4: board con un proyecto sin push → snapshot null y latest_received_at null; forma completa", async () => {
    const { cookie, userId } = await usuarioConSesion(1, "demo");
    const P = await crearProyecto(userId, { nombre: "Demo", token: "kbt_AbCd" + "x".repeat(39) });
    const res = await pedir("/board", { headers: { Cookie: cookie } });
    expect(res.status).toBe(200);
    comprobarCabecerasJson(res);
    const j = (await res.json()) as Record<string, any>;
    expect(j).toEqual({
      user: { login: "demo", avatar_url: null },
      server_time: AHORA.toISOString(),
      projects: [
        {
          id: P.id,
          name: "Demo",
          created_at: AHORA.toISOString(),
          token_hint: "kbt_AbCd…",
          token_created_at: AHORA.toISOString(),
          radar_enabled: false, // h2-diseno §2.1: apagado por defecto
          latest_received_at: null,
          last_seen_at: null,
          snapshot: null,
        },
      ],
    });
  });

  it("B5: board tras S1 → projects[0].snapshot es igual a JSON.parse del cuerpo de S1", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId);
    const body = cuerpo();
    expect((await enviar(P.token, body)).status).toBe(201);
    const texto = await (await pedir("/board", { headers: { Cookie: cookie } })).text();
    const j = JSON.parse(texto) as { projects: { snapshot: unknown; latest_received_at: string; last_seen_at: string }[] };
    expect(j.projects[0]!.snapshot).toEqual(JSON.parse(body));
    expect(j.projects[0]!.snapshot).toEqual(snapshotS());
    expect(j.projects[0]!.latest_received_at).toBe(AHORA.toISOString());
    expect(j.projects[0]!.last_seen_at).toBe(AHORA.toISOString());
  });

  it("B6: 3 proyectos creados en orden c, a, b → board en orden de creación", async () => {
    const { cookie } = await usuarioConSesion();
    for (const [i, n] of ["c", "a", "b"].entries()) {
      expect((await crearPorApi(cookie, n, new Date(AHORA.getTime() + i * 1000))).status).toBe(201);
    }
    const j = (await (await pedir("/board", { headers: { Cookie: cookie } })).json()) as { projects: { name: string }[] };
    expect(j.projects.map((p) => p.name)).toEqual(["c", "a", "b"]);
  });

  it("B7: board con o sin sesión → Cache-Control: no-store y sin Access-Control-*", async () => {
    const { cookie } = await usuarioConSesion();
    for (const r of [
      await pedir("/board", { headers: { Cookie: cookie, Origin: "https://evil.example" } }),
      await pedir("/board", { headers: { Origin: "https://evil.example" } }),
    ]) {
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(cabecerasAccessControl(r)).toEqual([]);
    }
  });

  it("board con 20 proyectos de unos 100 KiB cada uno devuelve los 20 snapshots intactos", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const s = snapshotS();
    // 200 pendientes externos × 490 caracteres ≈ 100 KiB por snapshot.
    s.tracks[0].external_pending = Array.from({ length: 200 }, (_, i) => `${i} ` + "v".repeat(485));
    const body = cuerpo(s);
    for (let i = 0; i < 20; i++) {
      const P = await crearProyecto(userId, { nombre: `P${i}`, creado: new Date(AHORA.getTime() + i) });
      await DB.prepare("UPDATE projects SET latest_body = ?1, latest_hash = 'h', latest_received_at = ?2, last_seen_at = ?2 WHERE id = ?3")
        .bind(body, AHORA.toISOString(), P.id)
        .run();
    }
    const j = (await (await pedir("/board", { headers: { Cookie: cookie } })).json()) as { projects: { snapshot: unknown }[] };
    expect(j.projects).toHaveLength(20);
    for (const p of j.projects) expect(p.snapshot).toEqual(s);
  });
});

describe("X1–X2 y convenciones de §4.1", () => {
  it("X1: GET /api/v1/health sin D1 → 200 {ok: true, api: v1}", async () => {
    const sinDb = { ...entorno(), DB: undefined } as unknown as ReturnType<typeof entorno>;
    const res = await pedir("/health", { envCompleto: sinDb });
    expect(res.status).toBe(200);
    comprobarCabecerasJson(res);
    expect(await res.json()).toEqual({ ok: true, api: "v1" });
  });

  it("X2: GET /api/v1/nada → 404 not_found en JSON", async () => {
    const res = await pedir("/nada");
    expect(res.status).toBe(404);
    comprobarCabecerasJson(res);
    expect((await errorDe(res)).code).toBe("not_found");
  });

  it("una ruta fuera de /api/v1 bajo /api → 404 not_found", async () => {
    const res = await pedir(`${ORIGEN}/api/v2/health`);
    expect(res.status).toBe(404);
    expect((await errorDe(res)).code).toBe("not_found");
  });

  it("H1-5: CSP y CORP en 200, 204, 302, 401, 404 y 405", async () => {
    const { cookie, userId } = await usuarioConSesion();
    const P = await crearProyecto(userId);
    const respuestas = [
      await pedir("/health"),
      await pedir(`/projects/${P.id}`, { method: "DELETE", headers: mutacion(cookie) }),
      await pedir("/auth/github/login"),
      await pedir("/board"),
      await pedir("/nada"),
      await pedir("/snapshots"),
    ];
    expect(respuestas.map((r) => r.status)).toEqual([200, 204, 302, 401, 404, 405]);
    for (const r of respuestas) {
      expect(r.headers.get("content-security-policy"), `HTTP ${r.status}`).toBe("default-src 'none'; frame-ancestors 'none'");
      expect(r.headers.get("cross-origin-resource-policy"), `HTTP ${r.status}`).toBe("same-origin");
    }
  });

  it("405 en /board con POST lleva Allow: GET", async () => {
    const res = await pedir("/board", { method: "POST", headers: { Origin: ORIGEN } });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET");
    expect((await errorDe(res)).code).toBe("method_not_allowed");
  });
});
