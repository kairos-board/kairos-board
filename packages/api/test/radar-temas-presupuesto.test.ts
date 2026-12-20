// H2 · T3: tope de 15 temas por usuario y por semana, y freno global de 2 USD por semana.
// Fuente: h2-diseno.md §2.2, §2.3, §3 (B25–B28), §4 (P3, P4, P5, P6, P8, S1, S11–S14).
import { beforeEach, describe, expect, it } from "vitest";
import { AHORA, DB, errorDe, usuarioConSesion } from "./ayuda.js";
import {
  MAXIMOS, MONTO_RESERVA, SEMANA, cuenta, crearCorrida, fijarGasto, interno, json, limpiarRadar, presupuesto, proyectoRadar, temas,
} from "./ayuda-radar.js";

beforeEach(limpiarRadar);

const dia = (n: number) => new Date(AHORA.getTime() - n * 86_400_000);
async function crearNews(extra: Record<string, unknown> = {}, env: Record<string, string | undefined> = {}) {
  return interno("runs", { body: { kind: "news", ...extra }, env });
}
const valores = (r: { topics: { value: string }[] }) => r.topics.map((t) => t.value);

describe("B25 / §2.2: tope de 15 temas por usuario y semana", () => {
  it("B25: 20 temas únicos → los 15 primeros del archivo quedan queued y 5 over_cap; el workflow solo recibe los 15", async () => {
    const { userId } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { temas: temas(20) });
    const res = await crearNews();
    expect(res.status).toBe(201);
    const j = await json(res);
    expect(j.packages).toBeUndefined();
    expect(Object.keys(j).sort()).toEqual(["run_id", "topics", "week"]);
    expect(valores(j)).toEqual(temas(15).map((t) => t.value));
    for (const t of j.topics) {
      expect(Object.keys(t).sort()).toEqual(["key", "topic_id", "value"]);
      expect(String(t.topic_id).length).toBeGreaterThan(0);
    }
    expect(await cuenta("radar_topic_usage", "status = 'queued'")).toBe(15);
    expect(await cuenta("radar_topic_usage", "status = 'over_cap'")).toBe(5);
    // S1: nada que identifique a proyectos o usuarios.
    const texto = JSON.stringify(j);
    expect(texto).not.toContain(P.id);
    expect(texto).not.toMatch(/project_id|user_id/);
  });

  it("el tope sale de RADAR_TOPICS_PER_USER_WEEK", async () => {
    const { userId } = await usuarioConSesion();
    await proyectoRadar(userId, { temas: temas(5) });
    const j = await json(await crearNews({}, { RADAR_TOPICS_PER_USER_WEEK: "3" }));
    expect(valores(j)).toEqual(["tema-01", "tema-02", "tema-03"]);
  });

  it("B26: el mismo tema en dos usuarios se consulta una vez y cuenta para los dos", async () => {
    const a = await usuarioConSesion(1, "ana");
    const b = await usuarioConSesion(2, "beto");
    await proyectoRadar(a.userId, { temas: [{ key: "Tecnologías", value: "React" }] });
    await proyectoRadar(b.userId, { temas: [{ key: "Tecnologías", value: "react" }] }); // misma norma: minúsculas
    const j = await json(await crearNews());
    expect(j.topics).toHaveLength(1);
    expect(await cuenta("radar_topic_usage")).toBe(2);
    expect(await cuenta("radar_topic_usage", `user_id = ${a.userId}`)).toBe(1);
    expect(await cuenta("radar_topic_usage", `user_id = ${b.userId}`)).toBe(1);
  });

  it("tema repetido en dos proyectos del mismo usuario cuenta una vez; el orden es por created_at del proyecto", async () => {
    const { userId } = await usuarioConSesion();
    // «nuevo» se crea después pero se inserta primero: debe ir después de «viejo» por created_at.
    const nuevo = await proyectoRadar(userId, { creado: dia(1), temas: [{ key: "k", value: "t-01" }, { key: "k", value: "t-15" }, { key: "k", value: "t-16" }] });
    await proyectoRadar(userId, { creado: dia(10), temas: Array.from({ length: 14 }, (_, i) => ({ key: "k", value: `t-${String(i + 1).padStart(2, "0")}` })) });
    const j = await json(await crearNews());
    // Únicos: t-01…t-14 (viejo) + t-15 (14+1 = 15, entra) + t-16 (16.º, over_cap). t-01 repetido cuenta una vez.
    expect(j.topics).toHaveLength(15);
    expect(valores(j)).toContain("t-15");
    expect(valores(j)).not.toContain("t-16");
    expect(await cuenta("radar_topic_usage", "status = 'over_cap'")).toBe(1);
    expect(await cuenta("radar_topic_usage")).toBe(16);
    expect(nuevo.id).toBeTruthy();
  });

  it("normaliza para deduplicar: NFC, espacios de más y mayúsculas son el mismo tema", async () => {
    const { userId } = await usuarioConSesion();
    await proyectoRadar(userId, { temas: [
      { key: "Tecnologías", value: "Café  Solo" },
      { key: " tecnologías ", value: "café solo" },
      { key: "Tecnologi\u0301as", value: "CAFÉ SOLO" }, // í descompuesta (NFD)
    ] });
    const j = await json(await crearNews());
    expect(j.topics).toHaveLength(1);
  });

  it("un tema con valor vacío no cuenta, no se consulta y no entra en radar_topic_usage", async () => {
    const { userId } = await usuarioConSesion();
    await proyectoRadar(userId, { temas: [{ key: "k", value: "   " }, { key: "k", value: "" }, { key: "k", value: "real" }] });
    const j = await json(await crearNews());
    expect(valores(j)).toEqual(["real"]);
    expect(await cuenta("radar_topic_usage")).toBe(1);
  });

  it("proyectos con el radar apagado, sin temas (NULL) o sin push reciente aportan 0 temas", async () => {
    const { userId } = await usuarioConSesion();
    await proyectoRadar(userId, { encendido: false, temas: temas(3, "apagado") });
    await proyectoRadar(userId, { temas: null });
    const j = await json(await crearNews());
    expect(j.topics).toEqual([]);
    expect(await cuenta("radar_topic_usage")).toBe(0);
  });

  it("los CVE no cuentan para el tope: una corrida cve no escribe radar_topic_usage", async () => {
    const { userId } = await usuarioConSesion();
    await proyectoRadar(userId, { temas: temas(20), deps: [{ ecosystem: "npm", name: "x", version: "1.0.0" }] });
    await interno("runs", { body: { kind: "cve" } });
    expect(await cuenta("radar_topic_usage")).toBe(0);
  });

  it("estados por proyecto en radar_run_projects: ok con temas en cola, over_cap si todos quedaron fuera, no_topics sin temas", async () => {
    const { userId } = await usuarioConSesion();
    const p1 = await proyectoRadar(userId, { creado: dia(10), temas: temas(15, "a") });
    const p2 = await proyectoRadar(userId, { creado: dia(5), temas: temas(2, "b") });
    const p3 = await proyectoRadar(userId, { creado: dia(3), temas: null });
    const { run_id } = await json(await crearNews());
    const est = Object.fromEntries((await DB.prepare("SELECT project_id, status FROM radar_run_projects WHERE run_id = ?1").bind(run_id).all<{ project_id: string; status: string }>()).results.map((r) => [r.project_id, r.status]));
    expect(est[p1.id]).toBe("ok");
    expect(est[p2.id]).toBe("over_cap");
    expect(est[p3.id]).toBe("no_topics");
  });

  it("P3: un force en la misma semana reutiliza radar_topic_usage: no da 15 temas más ni cambia los ya puestos en cola", async () => {
    const { userId } = await usuarioConSesion();
    const P = await proyectoRadar(userId, { temas: temas(20) });
    const primera = await json(await crearNews());
    await interno(`runs/${primera.run_id}/finish`, { body: { status: "ok" } });
    // El usuario agrega un tema nuevo (el 21.º) después de usar el cupo.
    await DB.prepare("UPDATE projects SET radar_topics = ?1 WHERE id = ?2").bind(JSON.stringify([...temas(20), ...temas(21).slice(20)]), P.id).run();
    const segunda = await crearNews({ force: true });
    expect(segunda.status).toBe(201);
    const j = await json(segunda);
    expect(valores(j)).toEqual(temas(15).map((t) => t.value)); // los mismos 15; el 21.º no entra
    expect(await cuenta("radar_topic_usage", "status = 'queued'")).toBe(15);
    expect(await cuenta("radar_topic_usage", "status = 'over_cap'")).toBe(6);
  });

  it("la semana siguiente el cupo se reinicia", async () => {
    const { userId } = await usuarioConSesion();
    await proyectoRadar(userId, { temas: temas(20) });
    const a = await json(await crearNews());
    await interno(`runs/${a.run_id}/finish`, { body: { status: "ok" } });
    const sigSemana = new Date(AHORA.getTime() + 7 * 86_400_000);
    const j = await json(await interno("runs", { body: { kind: "news" }, ahora: sigSemana }));
    expect(j.week).toBe("2026-W52");
    expect(j.topics).toHaveLength(15);
  });
});

describe("§2.3: reserve (P4, P8, S11, M4)", () => {
  // Por POST /runs: así la fila de radar_budget nace donde el diseño decida (creación de la corrida o primer reserve).
  async function corridaNews(env: Record<string, string | undefined> = {}) {
    const res = await interno("runs", { body: { kind: "news", force: true }, env });
    return (await json(res)).run_id as number;
  }

  it("201 {reservation_id, amount_micros}: el servidor calcula el monto con los precios (1000·1 + 500·5 + 2·10 000 = 23 500) y la fila de la semana nace con el tope de la var", async () => {
    const run = await corridaNews();
    const res = await interno(`runs/${run}/reserve`, { body: MAXIMOS });
    expect(res.status).toBe(201);
    const j = await json(res);
    expect(j.amount_micros).toBe(MONTO_RESERVA);
    expect(Object.keys(j).sort()).toEqual(["amount_micros", "reservation_id"]);
    expect(await presupuesto()).toEqual({ cap_micros: 2_000_000, spent_micros: 0, reserved_micros: MONTO_RESERVA });
    expect(await cuenta("radar_reservations", `run_id = ${run} AND settled_at IS NULL`)).toBe(1);
  });

  it("el tope de la semana se copia al crear la fila y no cambia si la var cambia después (INSERT OR IGNORE)", async () => {
    const run = await corridaNews({ RADAR_WEEKLY_CAP_MICROS: "500000" });
    await interno(`runs/${run}/reserve`, { body: MAXIMOS, env: { RADAR_WEEKLY_CAP_MICROS: "500000" } });
    expect((await presupuesto())!.cap_micros).toBe(500_000);
    await interno(`runs/${run}/reserve`, { body: MAXIMOS, env: { RADAR_WEEKLY_CAP_MICROS: "9000000" } });
    expect((await presupuesto())!.cap_micros).toBe(500_000);
  });

  it("P4 / B27: en el borde exacto pasa (spent + reserved + monto = 2 000 000) y un micro más no (409 budget_exhausted)", async () => {
    const run = await corridaNews();
    await fijarGasto(2_000_000 - MONTO_RESERVA); // cabe justo
    const ok = await interno(`runs/${run}/reserve`, { body: MAXIMOS });
    expect(ok.status).toBe(201);
    expect(await presupuesto()).toMatchObject({ spent_micros: 2_000_000 - MONTO_RESERVA, reserved_micros: MONTO_RESERVA });

    await limpiarRadar();
    const run2 = await corridaNews();
    await fijarGasto(2_000_000 - MONTO_RESERVA + 1); // total 2 000 001
    const no = await interno(`runs/${run2}/reserve`, { body: MAXIMOS });
    expect(no.status).toBe(409);
    const e = await errorDe(no);
    expect(e.code).toBe("budget_exhausted");
    expect(e.message).toBe("Se alcanzó el presupuesto de la semana.");
    expect(await cuenta("radar_reservations")).toBe(0);
    expect((await presupuesto())!.reserved_micros).toBe(0);
  });

  it("las reservas abiertas también cuentan contra el tope", async () => {
    const run = await corridaNews();
    await fijarGasto(0, SEMANA, 2_000_000, 2_000_000 - MONTO_RESERVA + 1);
    expect((await interno(`runs/${run}/reserve`, { body: MAXIMOS })).status).toBe(409);
  });

  it("S11: dos reserve concurrentes que juntas pasan del tope → solo una da 201", async () => {
    const run = await corridaNews();
    await fijarGasto(2_000_000 - MONTO_RESERVA - 10_000); // cabe una, no dos
    const [a, b] = await Promise.all([interno(`runs/${run}/reserve`, { body: MAXIMOS }), interno(`runs/${run}/reserve`, { body: MAXIMOS })]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await cuenta("radar_reservations")).toBe(1);
    expect((await presupuesto())!.reserved_micros).toBe(MONTO_RESERVA);
  });

  it("P8: cantidades fuera de rango, no enteras o de otro tipo → 422; nada se reserva", async () => {
    const run = await corridaNews();
    const malos = [
      { ...MAXIMOS, max_input_tokens: -1 },
      { ...MAXIMOS, max_output_tokens: 10 ** 12 },
      { ...MAXIMOS, max_web_searches: 10 ** 6 },
      { ...MAXIMOS, max_input_tokens: 1.5 },
      { ...MAXIMOS, max_input_tokens: "1000" },
      { ...MAXIMOS, max_output_tokens: null },
      { max_input_tokens: 1000, max_output_tokens: 500 },
      { ...MAXIMOS, amount: 1 }, // el cliente no puede mandar el monto
    ];
    for (const body of malos) {
      const res = await interno(`runs/${run}/reserve`, { body });
      expect(res.status, JSON.stringify(body)).toBe(422);
    }
    expect(await cuenta("radar_reservations")).toBe(0);
  });

  it("P8: sin RADAR_PRICES o con precios inválidos → 503 prices_unavailable (falla cerrada), sin reservar", async () => {
    const run = await corridaNews();
    for (const precios of [undefined, "", "no-es-json", "{}", '{"input_per_mtok":-1,"output_per_mtok":1,"search":1}', "[]"]) {
      const res = await interno(`runs/${run}/reserve`, { body: MAXIMOS, env: { RADAR_PRICES: precios } });
      expect(res.status, String(precios)).toBe(503);
      expect((await errorDe(res)).code).toBe("prices_unavailable");
    }
    expect(await cuenta("radar_reservations")).toBe(0);
  });
});

describe("§2.3: charge (P5, S12, S13)", () => {
  async function conReserva() {
    const run = (await json(await interno("runs", { body: { kind: "news", force: true } }))).run_id as number;
    const r = await json(await interno(`runs/${run}/reserve`, { body: MAXIMOS }));
    return { run, rid: r.reservation_id as number };
  }

  it("P5: cobra con el precio del servidor: 800·1 + 400·5 + 1·10 000 = 12 800; spent sube, reserved baja y la corrida acumula el uso", async () => {
    const { run, rid } = await conReserva();
    const res = await interno(`runs/${run}/charge`, { body: { reservation_id: rid, input_tokens: 800, output_tokens: 400, web_searches: 1 } });
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ cost_usd_micros: 12_800, spent_micros: 12_800 });
    expect(await presupuesto()).toMatchObject({ spent_micros: 12_800, reserved_micros: 0 });
    expect(await DB.prepare("SELECT input_tokens, output_tokens, web_searches, cost_usd_micros FROM radar_runs WHERE id = ?1").bind(run).first()).toEqual({
      input_tokens: 800, output_tokens: 400, web_searches: 1, cost_usd_micros: 12_800,
    });
    expect((await DB.prepare("SELECT settled_at FROM radar_reservations WHERE id = ?1").bind(rid).first<{ settled_at: string | null }>())!.settled_at).not.toBeNull();
  });

  it("dos charge de la misma corrida acumulan en la corrida y en la semana", async () => {
    const { run, rid } = await conReserva();
    const r2 = await json(await interno(`runs/${run}/reserve`, { body: MAXIMOS }));
    await interno(`runs/${run}/charge`, { body: { reservation_id: rid, input_tokens: 100, output_tokens: 0, web_searches: 0 } });
    const res = await interno(`runs/${run}/charge`, { body: { reservation_id: r2.reservation_id, input_tokens: 200, output_tokens: 0, web_searches: 0 } });
    expect(await json(res)).toEqual({ cost_usd_micros: 200, spent_micros: 300 });
    expect((await DB.prepare("SELECT input_tokens, cost_usd_micros FROM radar_runs WHERE id = ?1").bind(run).first())).toEqual({ input_tokens: 300, cost_usd_micros: 300 });
  });

  it("si el costo real pasa de la reserva se cobra igual y el exceso queda en radar_runs.error", async () => {
    const { run, rid } = await conReserva();
    const res = await interno(`runs/${run}/charge`, { body: { reservation_id: rid, input_tokens: 100_000, output_tokens: 0, web_searches: 0 } });
    expect(res.status).toBe(200);
    expect((await json(res)).cost_usd_micros).toBe(100_000); // > 23 500
    expect(await presupuesto()).toMatchObject({ spent_micros: 100_000, reserved_micros: 0 });
    const f = await DB.prepare("SELECT error FROM radar_runs WHERE id = ?1").bind(run).first<{ error: string | null }>();
    expect(f!.error).toBeTruthy();
    expect(f!.error!.length).toBeLessThanOrEqual(500);
  });

  it("un segundo charge de la misma reserva → 409 already_settled y no cobra dos veces", async () => {
    const { run, rid } = await conReserva();
    const body = { reservation_id: rid, input_tokens: 800, output_tokens: 400, web_searches: 1 };
    expect((await interno(`runs/${run}/charge`, { body })).status).toBe(200);
    const otra = await interno(`runs/${run}/charge`, { body });
    expect(otra.status).toBe(409);
    expect((await errorDe(otra)).code).toBe("already_settled");
    expect((await presupuesto())!.spent_micros).toBe(12_800);
  });

  it("S12: doble charge en paralelo → una sola liquidación", async () => {
    const { run, rid } = await conReserva();
    const body = { reservation_id: rid, input_tokens: 800, output_tokens: 400, web_searches: 1 };
    const [a, b] = await Promise.all([interno(`runs/${run}/charge`, { body }), interno(`runs/${run}/charge`, { body })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await presupuesto()).toMatchObject({ spent_micros: 12_800, reserved_micros: 0 });
  });

  it("S13: charge con una reserva de otra corrida → 404 y nada cambia; reserva inexistente → 404", async () => {
    const { rid } = await conReserva();
    const otraRun = await crearCorrida("news", { status: "running", startedAt: new Date(AHORA.getTime() - 60_000) });
    const res = await interno(`runs/${otraRun}/charge`, { body: { reservation_id: rid, input_tokens: 1, output_tokens: 1, web_searches: 0 } });
    expect(res.status).toBe(404);
    expect(await presupuesto()).toMatchObject({ spent_micros: 0, reserved_micros: MONTO_RESERVA });
    const no = await interno(`runs/${otraRun}/charge`, { body: { reservation_id: 987654, input_tokens: 1, output_tokens: 1, web_searches: 0 } });
    expect(no.status).toBe(404);
  });

  it("el cuerpo no puede traer el costo: cantidades negativas o no enteras → 422", async () => {
    const { run, rid } = await conReserva();
    for (const extra of [{ input_tokens: -5 }, { output_tokens: 1.5 }, { web_searches: "1" }, { cost_usd_micros: 1 }]) {
      const res = await interno(`runs/${run}/charge`, { body: { reservation_id: rid, input_tokens: 1, output_tokens: 1, web_searches: 0, ...extra } });
      expect(res.status, JSON.stringify(extra)).toBe(422);
    }
    expect((await presupuesto())!.spent_micros).toBe(0);
  });
});
