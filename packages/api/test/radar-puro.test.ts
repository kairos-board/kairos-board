// H2 · funciones puras y de D1 de packages/api/src/radar/ (h2-diseno.md §2.4). Se importan de `../src/radar/index.js`.
// Casos: P1, P2, P4, P5, P6, S11, S12 y el secreto en tiempo constante con rotación (B1, B31).
import { beforeEach, describe, expect, it } from "vitest";
import { AHORA, DB, entorno } from "./ayuda.js";
import { MONTO_RESERVA, PRECIOS, SECRETO, SECRETO_NEXT, SEMANA, crearCorrida, fijarGasto, limpiarRadar, presupuesto } from "./ayuda-radar.js";

const radar = () => import("../src/radar/index.js");

beforeEach(limpiarRadar);

describe("isoWeek (UTC)", () => {
  it("2026-12-16 (miércoles) es 2026-W51", async () => {
    const { isoWeek } = await radar();
    expect(isoWeek(AHORA)).toBe("2026-W51");
  });
  it("lunes 2026-12-14 y domingo 2026-12-20 caen en W51; el lunes 21 en W52", async () => {
    const { isoWeek } = await radar();
    expect(isoWeek(new Date("2026-12-14T00:00:00Z"))).toBe("2026-W51");
    expect(isoWeek(new Date("2026-12-20T23:59:59Z"))).toBe("2026-W51");
    expect(isoWeek(new Date("2026-12-21T00:00:00Z"))).toBe("2026-W52");
  });
  it("2026 tiene semana 53 (empieza en jueves); 2027-01-03 sigue en 2026-W53 y 2027-01-04 abre 2027-W01", async () => {
    const { isoWeek } = await radar();
    expect(isoWeek(new Date("2026-12-28T00:00:00Z"))).toBe("2026-W53");
    expect(isoWeek(new Date("2027-01-03T23:59:59Z"))).toBe("2026-W53");
    expect(isoWeek(new Date("2027-01-04T00:00:00Z"))).toBe("2027-W01");
  });
  it("el año ISO puede adelantarse: 2024-12-30 es 2025-W01; y 2025-12-29 es 2026-W01", async () => {
    const { isoWeek } = await radar();
    expect(isoWeek(new Date("2024-12-30T00:00:00Z"))).toBe("2025-W01");
    expect(isoWeek(new Date("2025-12-29T00:00:00Z"))).toBe("2026-W01");
  });
  it("usa UTC, no la hora local: 2026-12-27T23:30:00-06:00 ya es lunes 28 en UTC → W53", async () => {
    const { isoWeek } = await radar();
    expect(isoWeek(new Date("2026-12-27T23:30:00-06:00"))).toBe("2026-W53");
  });
});

describe("P1: normalizeTopic (§2.2)", () => {
  it("minúsculas, espacios recortados y rachas colapsadas, unidos con U+001F", async () => {
    const { normalizeTopic } = await radar();
    expect(normalizeTopic("  Tecnologías ", "  React,   Cloudflare  Workers ")).toBe("tecnologías\u001freact, cloudflare workers");
  });
  it("NFC: «é» compuesta y descompuesta dan lo mismo", async () => {
    const { normalizeTopic } = await radar();
    expect(normalizeTopic("k", "Caf\u0065\u0301")).toBe(normalizeTopic("k", "Caf\u00e9"));
    expect(normalizeTopic("k", "Caf\u00e9")).toBe("k\u001fcafé");
  });
  it("valor vacío o solo espacios → null (no cuenta ni se consulta)", async () => {
    const { normalizeTopic } = await radar();
    expect(normalizeTopic("k", "")).toBeNull();
    expect(normalizeTopic("k", "    ")).toBeNull();
  });
  it("Unicode fuera del latín se conserva: «日本語»", async () => {
    const { normalizeTopic } = await radar();
    expect(normalizeTopic("Etiqueta", "日本語 ABC")).toBe("etiqueta\u001f日本語 abc");
  });
});

describe("P2: selectTopics (§2.2, §2.4)", () => {
  const proy = (id: string, created_at: string, valores: string[]) => ({ id, created_at, topics: valores.map((value) => ({ key: "k", value })) });
  const nombres = (n: number, desde = 1) => Array.from({ length: n }, (_, i) => `t${String(desde + i).padStart(2, "0")}`);

  it("20 temas únicos con tope 15: 15 en cola, 5 fuera, en el orden del archivo", async () => {
    const { selectTopics } = await radar();
    const r = selectTopics([proy("p1", "2026-01-01T00:00:00Z", nombres(20))], new Map(), 15);
    expect(r.queued.map((t) => t.value)).toEqual(nombres(15));
    expect(r.overCap).toHaveLength(5);
    expect(r.queued.every((t) => t.projectIds.length === 1 && t.projectIds[0] === "p1")).toBe(true);
  });

  it("un tema repetido en dos proyectos cuenta una vez y lista a los dos; el orden es created_at, luego id", async () => {
    const { selectTopics } = await radar();
    const r = selectTopics(
      [proy("pB", "2026-02-01T00:00:00Z", ["compartido", "solo-b"]), proy("pA", "2026-01-01T00:00:00Z", ["compartido", "solo-a"])],
      new Map(),
      15,
    );
    expect(r.queued.map((t) => t.value)).toEqual(["compartido", "solo-a", "solo-b"]);
    expect(r.queued[0]!.projectIds.slice().sort()).toEqual(["pA", "pB"]);
    expect(r.overCap).toEqual([]);
  });

  it("mismo created_at: desempata por id", async () => {
    const { selectTopics } = await radar();
    const r = selectTopics([proy("p2", "2026-01-01T00:00:00Z", ["segundo"]), proy("p1", "2026-01-01T00:00:00Z", ["primero"])], new Map(), 15);
    expect(r.queued.map((t) => t.value)).toEqual(["primero", "segundo"]);
  });

  it("el duplicado cuenta una vez contra el tope: 14 + (1 repetido) + 1 nuevo = 15 en cola, 0 fuera", async () => {
    const { selectTopics } = await radar();
    const r = selectTopics([proy("p1", "2026-01-01T00:00:00Z", nombres(14)), proy("p2", "2026-02-01T00:00:00Z", ["t01", "t15"])], new Map(), 15);
    expect(r.queued).toHaveLength(15);
    expect(r.overCap).toEqual([]);
  });

  it("temas con valor vacío se ignoran", async () => {
    const { selectTopics } = await radar();
    const r = selectTopics([proy("p1", "2026-01-01T00:00:00Z", ["", "  ", "real"])], new Map(), 15);
    expect(r.queued.map((t) => t.value)).toEqual(["real"]);
  });

  it("duplicados que difieren solo en mayúsculas o espacios son un tema; el hash es igual y distinto de otros", async () => {
    const { selectTopics } = await radar();
    const r = selectTopics([proy("p1", "2026-01-01T00:00:00Z", ["Hola  Mundo", "hola mundo", "otro"])], new Map(), 15);
    expect(r.queued).toHaveLength(2);
    expect(new Set(r.queued.map((t) => t.hash)).size).toBe(2);
  });

  it("tope 0 deja todo fuera", async () => {
    const { selectTopics } = await radar();
    const r = selectTopics([proy("p1", "2026-01-01T00:00:00Z", nombres(3))], new Map(), 0);
    expect(r.queued).toEqual([]);
    expect(r.overCap).toHaveLength(3);
  });
});

describe("P5 / P6: costos (§2.3, §2.4)", () => {
  it("reservationMicros: 1000·1 + 500·5 + 2·10 000 = 23 500", async () => {
    const { reservationMicros } = await radar();
    expect(reservationMicros({ input: 1000, output: 500, searches: 2 }, PRECIOS as never)).toBe(MONTO_RESERVA);
  });
  it("costMicros usa el precio del servidor: 800·1 + 400·5 + 1·10 000 = 12 800", async () => {
    const { costMicros } = await radar();
    expect(costMicros({ input_tokens: 800, output_tokens: 400, web_searches: 1 }, PRECIOS as never)).toBe(12_800);
  });
  it("redondea siempre hacia arriba (ceil): 1 token a 0,8 micros = 1; 3 tokens a 0,8 = 2,4 → 3; 5 tokens a 0,8 = 4 exacto", async () => {
    const { costMicros } = await radar();
    const p = { ...PRECIOS, input_per_mtok: 800_000 } as never;
    expect(costMicros({ input_tokens: 1, output_tokens: 0, web_searches: 0 }, p)).toBe(1);
    expect(costMicros({ input_tokens: 3, output_tokens: 0, web_searches: 0 }, p)).toBe(3);
    expect(costMicros({ input_tokens: 5, output_tokens: 0, web_searches: 0 }, p)).toBe(4);
    expect(costMicros({ input_tokens: 0, output_tokens: 0, web_searches: 0 }, p)).toBe(0);
  });
  it("el resultado es entero (micro-USD sin coma flotante)", async () => {
    const { costMicros, reservationMicros } = await radar();
    const p = { input_per_mtok: 333_333, output_per_mtok: 777_777, search: 1 } as never;
    expect(Number.isInteger(costMicros({ input_tokens: 7, output_tokens: 11, web_searches: 3 }, p))).toBe(true);
    expect(Number.isInteger(reservationMicros({ input: 7, output: 11, searches: 3 }, p))).toBe(true);
  });
});

describe("reserve / settle sobre D1 (P4, S11, S12)", () => {
  async function nueva() {
    return crearCorrida("news");
  }

  it("P4: 2 000 000 pasa en una semana vacía; 2 000 001 no", async () => {
    const { reserve } = await radar();
    const run = await nueva();
    await fijarGasto(0); // la fila de la semana la crea quien arma la corrida (ver informe)
    expect(await reserve(DB, run, SEMANA, 2_000_001)).toBeNull();
    expect((await presupuesto())!.reserved_micros).toBe(0);
    const id = await reserve(DB, run, SEMANA, 2_000_000);
    expect(typeof id).toBe("number");
    expect(await presupuesto()).toMatchObject({ cap_micros: 2_000_000, reserved_micros: 2_000_000, spent_micros: 0 });
    expect(await reserve(DB, run, SEMANA, 1)).toBeNull();
  });

  it("S11: dos reserve en paralelo que juntas pasan del tope: solo una devuelve id", async () => {
    const { reserve } = await radar();
    const run = await nueva();
    await fijarGasto(0);
    const [a, b] = await Promise.all([reserve(DB, run, SEMANA, 1_200_000), reserve(DB, run, SEMANA, 1_200_000)]);
    expect([a, b].filter((x) => x === null)).toHaveLength(1);
    expect((await presupuesto())!.reserved_micros).toBe(1_200_000);
  });

  it("settle: ok una vez; la segunda «settled»; una reserva de otra corrida «not_found»", async () => {
    const { reserve, settle } = await radar();
    const run = await nueva();
    const otra = await crearCorrida("news");
    await fijarGasto(0);
    const id = (await reserve(DB, run, SEMANA, 50_000))!;
    expect(await settle(DB, otra, id, 10)).toBe("not_found");
    expect(await settle(DB, run, id, 12_345)).toBe("ok");
    expect(await settle(DB, run, id, 12_345)).toBe("settled");
    expect(await presupuesto()).toMatchObject({ spent_micros: 12_345, reserved_micros: 0 });
  });

  it("S12: dos settle en paralelo de la misma reserva: una «ok» y una «settled»", async () => {
    const { reserve, settle } = await radar();
    const run = await nueva();
    await fijarGasto(0);
    const id = (await reserve(DB, run, SEMANA, 50_000))!;
    const r = await Promise.all([settle(DB, run, id, 100), settle(DB, run, id, 100)]);
    expect(r.slice().sort()).toEqual(["ok", "settled"]);
    expect((await presupuesto())!.spent_micros).toBe(100);
  });

  it("si lo real pasa de la reserva, settle cobra lo real y reserved no queda negativo", async () => {
    const { reserve, settle } = await radar();
    const run = await nueva();
    await fijarGasto(0);
    const id = (await reserve(DB, run, SEMANA, 1_000))!;
    expect(await settle(DB, run, id, 5_000)).toBe("ok");
    expect(await presupuesto()).toMatchObject({ spent_micros: 5_000, reserved_micros: 0 });
  });
});

describe("verifyRadarSecret (B1, B31)", () => {
  const env = (extra: Record<string, string | undefined> = {}) => entorno({ RADAR_SECRET: SECRETO, ...extra } as never);

  it("acepta el principal y el NEXT; rechaza otro, vacío, nulo o sin prefijo Bearer", async () => {
    const { verifyRadarSecret } = await radar();
    const e = env({ RADAR_SECRET_NEXT: SECRETO_NEXT });
    expect(await verifyRadarSecret(`Bearer ${SECRETO}`, e)).toBe(true);
    expect(await verifyRadarSecret(`Bearer ${SECRETO_NEXT}`, e)).toBe(true);
    expect(await verifyRadarSecret("Bearer otro", e)).toBe(false);
    expect(await verifyRadarSecret("Bearer ", e)).toBe(false);
    expect(await verifyRadarSecret("", e)).toBe(false);
    expect(await verifyRadarSecret(null, e)).toBe(false);
    expect(await verifyRadarSecret(SECRETO, e)).toBe(false); // sin «Bearer »
  });

  it("sin RADAR_SECRET nunca acepta, ni siquiera un Bearer vacío o igual a NEXT ausente", async () => {
    const { verifyRadarSecret } = await radar();
    const sin = env({ RADAR_SECRET: undefined });
    expect(await verifyRadarSecret(`Bearer ${SECRETO}`, sin)).toBe(false);
    expect(await verifyRadarSecret("Bearer ", sin)).toBe(false);
    expect(await verifyRadarSecret("Bearer undefined", sin)).toBe(false);
  });

  it("un prefijo o una extensión del secreto no valen (comparación completa, de longitud distinta)", async () => {
    const { verifyRadarSecret } = await radar();
    expect(await verifyRadarSecret(`Bearer ${SECRETO.slice(0, -1)}`, env())).toBe(false);
    expect(await verifyRadarSecret(`Bearer ${SECRETO}x`, env())).toBe(false);
  });

  it("corre las dos comparaciones aunque la primera acierte: con el principal correcto y NEXT roto sigue devolviendo true sin lanzar", async () => {
    const { verifyRadarSecret } = await radar();
    expect(await verifyRadarSecret(`Bearer ${SECRETO}`, env({ RADAR_SECRET_NEXT: "" }))).toBe(true);
  });
});
