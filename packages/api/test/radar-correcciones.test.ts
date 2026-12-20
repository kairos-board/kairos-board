// Regresiones de la revisión de H2 (revisor y seguridad): finish con error en ok, run_running, topic_id, reserve y temas.
import { beforeEach, describe, expect, it } from "vitest";
import { AHORA, DB, cuerpo, enviar, errorDe, mutacion, pedir, usuarioConSesion } from "./ayuda.js";
import { MAXIMOS, crearCorrida, dep, interno, json, limpiarRadar, proyectoRadar, snapshotConDeps, temas } from "./ayuda-radar.js";

beforeEach(limpiarRadar);

describe("finish acepta error también con status ok", () => {
  it("guarda «truncated_ids N» y lo deja en radar_runs.error", async () => {
    const { run_id } = await json(await interno("runs", { body: { kind: "cve" } }));
    const res = await interno(`runs/${run_id}/finish`, { body: { status: "ok", osv_queries: 3, error: "truncated_ids 612" } });
    expect(res.status).toBe(200);
    expect(await DB.prepare("SELECT status, error FROM radar_runs WHERE id = ?1").bind(run_id).first()).toEqual({ status: "ok", error: "truncated_ids 612" });
  });
  it("sanea control y bidi (incluidos U+061C, U+200E, U+2028) y recorta a 500", async () => {
    const { run_id } = await json(await interno("runs", { body: { kind: "cve" } }));
    await interno(`runs/${run_id}/finish`, { body: { status: "ok", error: "a\u202Eb\u061Cc\u200Ed\u2028e\u0007" + "x".repeat(600) } });
    const e = (await DB.prepare("SELECT error FROM radar_runs WHERE id = ?1").bind(run_id).first<{ error: string }>())!.error;
    expect(e).toMatch(/^a b c d e /);
    expect(e).not.toMatch(/[\u202E\u061C\u200E\u2028\u0007]/);
    expect(e.length).toBeLessThanOrEqual(500);
  });
});

describe("run_running: cualquier corrida del tipo en curso bloquea, con o sin force", () => {
  it("una corrida recién creada da 409 run_running aunque se use force", async () => {
    expect((await interno("runs", { body: { kind: "cve" } })).status).toBe(201);
    for (const force of [false, true]) {
      const res = await interno("runs", { body: { kind: "cve", force } });
      expect(res.status).toBe(409);
      expect((await errorDe(res)).code).toBe("run_running");
    }
  });
});

describe("topic_id opaco y propio de la corrida; reserve solo en news", () => {
  it("el mismo tema recibe un topic_id distinto en cada corrida y no es el hash guardado", async () => {
    const { userId } = await usuarioConSesion();
    await proyectoRadar(userId, { temas: temas(1) });
    const a = await json(await interno("runs", { body: { kind: "news" } }));
    await interno(`runs/${a.run_id}/finish`, { body: { status: "ok" } });
    const b = await json(await interno("runs", { body: { kind: "news", force: true } }));
    expect(a.topics[0].topic_id).not.toBe(b.topics[0].topic_id);
    const hash = (await DB.prepare("SELECT topic_hash FROM radar_topic_usage").first<{ topic_hash: string }>())!.topic_hash;
    expect(a.topics[0].topic_id).not.toBe(hash);
  });
  it("reserve sobre una corrida cve → 404", async () => {
    const run = await crearCorrida("cve", { status: "running" });
    expect((await interno(`runs/${run}/reserve`, { body: MAXIMOS })).status).toBe(404);
  });
});

describe("encender el radar toma los temas de latest_body (push unchanged no los actualiza)", () => {
  it("push con el radar apagado, luego PATCH radar:true: radar_topics sale del snapshot guardado", async () => {
    const { userId, cookie } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { encendido: false });
    const tm = [{ key: "Tecnologías", value: "React" }, { key: "Otro", value: "Bun" }];
    expect((await enviar(P.token, cuerpo(snapshotConDeps([dep("x")], tm)), { projectId: P.id })).status).toBe(201);
    const res = await pedir(`/projects/${P.id}`, { method: "PATCH", headers: mutacion(cookie), body: '{"radar":true}' });
    expect(res.status).toBe(200);
    const f = await DB.prepare("SELECT radar_topics, radar_deps FROM projects WHERE id = ?1").bind(P.id).first<{ radar_topics: string; radar_deps: string | null }>();
    expect(JSON.parse(f!.radar_topics)).toEqual(tm);
    expect(f!.radar_deps).toBeNull();
    void AHORA;
  });
});
