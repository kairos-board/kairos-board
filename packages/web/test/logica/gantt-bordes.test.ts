// E3 · Bordes de la geometría del Gantt que no están en la tabla de h1-web.md §5.10 pero salen de sus reglas.
// Hoy = 2026-12-16 → ventana 2026-11-01 … 2027-05-30 (210 días), salvo el caso del año bisiesto.
import { describe, expect, it } from "vitest";
import { geometriaPista, marcasMes, ventana, x, X_HOY } from "../../src/logica/gantt";
import { HOY, hito, pista } from "../datos/fabricas";

const V = ventana(HOY);
const pct = (dias: number) => (dias / 210) * 100;

describe("cascada de fechas que atraviesa hitos sin fecha", () => {
  // H0 30 nov · H1 sin fecha · H2 15 ene. `previo` solo cambia con los hitos con fecha.
  const t = pista({
    milestones: [
      hito({ id: "H0", fecha: "2026-11-30", complete: true, status: "met" }),
      hito({ id: "H1", name: "Intermedio" }),
      hito({ id: "H2", name: "Cierre", fecha: "2027-01-15" }),
    ],
    nextMilestone: "H1 Intermedio",
  });
  const g = geometriaPista(t, "2026-11-01", HOY, V, false);

  it("H2 empieza donde terminó H0 (30 nov), no en el hito sin fecha", () => {
    expect(g.bloques.map((b) => b.milestoneIndex)).toEqual([0, 2]);
    expect(g.bloques[1]).toMatchObject({ desde: "2026-11-30", hasta: "2027-01-15", esPrimero: false });
    // 11-01 → 11-30 = 29 días; 11-01 → 01-15 = 30 + 31 + 14 = 75 días
    expect(g.bloques[1]!.izq).toBeCloseTo(pct(29), 6);
    expect(g.bloques[1]!.ancho).toBeCloseTo(pct(46), 6);
  });

  it("«+1 hito sin fecha» junto al final (x(fin) = 35,71 ≤ 84) y sin remate", () => {
    expect(g.sinFecha).not.toBeNull();
    expect(g.sinFecha!.n).toBe(1);
    expect(g.sinFecha!.x).toBeCloseTo(pct(75), 6);
    expect(g.remate).toBeNull();
  });
});

describe("remate, «sin fecha» abajo a la derecha y poste", () => {
  it("sin hitos sin fecha y x(fin) < 88 → remate en x(fin)", () => {
    const g = geometriaPista(pista({ milestones: [hito({ fecha: "2027-01-15" })] }), "2026-11-01", HOY, V, false);
    expect(g.sinFecha).toBeNull();
    expect(g.remate!.x).toBeCloseTo(pct(75), 6);
  });

  it("x(fin) ≥ 88 → sin remate (10 may = 190 días = 90,48 %)", () => {
    const g = geometriaPista(pista({ milestones: [hito({ fecha: "2027-05-10" })] }), "2026-11-01", HOY, V, false);
    expect(g.remate).toBeNull();
  });

  it("con un hito sin fecha y x(fin) > 84 → sinFecha.x = null (abajo a la derecha)", () => {
    const g = geometriaPista(pista({ milestones: [hito({ fecha: "2027-05-10" }), hito({ id: "H1", name: "Luego" })] }), "2026-11-01", HOY, V, false);
    expect(g.sinFecha).toEqual({ n: 1, x: null });
  });

  it("poste en x(inicio) sin cortar cuando el inicio cae dentro de la ventana (4 nov = 1,43 %)", () => {
    const g = geometriaPista(pista({ milestones: [hito({ fecha: "2026-12-30" })] }), "2026-11-04", HOY, V, false);
    expect(g.poste!.cortado).toBe(false);
    expect(g.poste!.x).toBeCloseTo(pct(3), 6);
  });
});

describe("banderines y bordes de la ventana", () => {
  it("primer bloque angosto (10 días = 4,76 % < 12) → sin banderín de inicio; medio sí, angosto no", () => {
    const g = geometriaPista(pista({ milestones: [hito({ fecha: "2026-12-20" })] }), "2026-12-10", HOY, V, false);
    expect(g.bloques[0]).toMatchObject({ esPrimero: true, banderinInicio: false, banderinFin: true, medio: true, angosto: false });
  });

  it("fecha justo en el fin de la ventana (30 may): z = 100 → banderín de fin y sin corte", () => {
    const g = geometriaPista(pista({ milestones: [hito({ fecha: "2027-05-30" })] }), "2026-11-01", HOY, V, false);
    expect(g.bloques[0]).toMatchObject({ cortadoFin: false, banderinFin: true });
    expect(g.bloques[0]!.izq + g.bloques[0]!.ancho).toBeCloseTo(100, 6);
  });

  it("un día después (31 may): cortado al final, ancho recortado a 100 y sin banderín de fin", () => {
    const g = geometriaPista(pista({ milestones: [hito({ fecha: "2027-05-31" })] }), "2026-11-01", HOY, V, false);
    expect(g.bloques[0]).toMatchObject({ cortadoFin: true, banderinFin: false });
    expect(g.bloques[0]!.izq + g.bloques[0]!.ancho).toBeCloseTo(100, 6);
  });

  it("fecha justo en el inicio de la ventana (1 nov) con inicio antes: z = 0 no es < 0 → hay bloque de ancho 0, cortado", () => {
    const g = geometriaPista(
      pista({ milestones: [hito({ fecha: "2026-11-01", status: "overdue" }), hito({ id: "H1", name: "Sigue", fecha: "2027-01-15", status: "at_risk" })] }),
      "2026-10-01",
      HOY,
      V,
      false,
    );
    expect(g.bloques).toHaveLength(2);
    expect(g.bloques[0]).toMatchObject({ izq: 0, cortadoInicio: true, angosto: true, banderinInicio: false });
    expect(g.bloques[0]!.ancho).toBeCloseTo(0, 6);
    // retraso del vencido: de x(1 nov) = 0 a X_HOY
    expect(g.bloques[0]!.retraso!.izq).toBeCloseTo(0, 6);
    expect(g.bloques[0]!.retraso!.ancho).toBeCloseTo(X_HOY, 6);
  });

  it("vencido con el bloque cortado al inicio: retraso de x(10 nov) = 4,29 a X_HOY (36 días = 17,14 %)", () => {
    const g = geometriaPista(pista({ milestones: [hito({ fecha: "2026-11-10", status: "overdue" })] }), "2026-08-01", HOY, V, false);
    expect(g.bloques[0]!.cortadoInicio).toBe(true);
    expect(g.bloques[0]!.retraso!.izq).toBeCloseTo(pct(9), 6);
    expect(g.bloques[0]!.retraso!.ancho).toBeCloseTo(pct(36), 6);
  });
});

describe("píldora: el anterior con fecha se busca saltando los hitos sin fecha", () => {
  it("H0 cumplido el 10 ene · H1 sin fecha cumplido · H2 siguiente el 1 mar → x = x(10 ene) = 33,33 %", () => {
    const t = pista({
      milestones: [
        hito({ id: "H0", complete: true, fecha: "2027-01-10", status: "met" }),
        hito({ id: "H1", name: "Puente", complete: true }),
        hito({ id: "H2", name: "Final", fecha: "2027-03-01" }),
      ],
      task: "Cerrar el informe",
    });
    expect(geometriaPista(t, "2026-11-01", HOY, V, false).pildora!.x).toBeCloseTo(pct(70), 6);
  });

  it("si el hito siguiente no tiene fecha → x = X_HOY", () => {
    const t = pista({
      milestones: [hito({ id: "H0", complete: true, fecha: "2027-01-10", status: "met" }), hito({ id: "H1", name: "Sin fecha" })],
      task: "Algo",
    });
    expect(geometriaPista(t, "2026-11-01", HOY, V, false).pildora!.x).toBeCloseTo(X_HOY, 6);
  });
});

describe("ventana con año bisiesto (hoy 2028-02-10)", () => {
  const VB = ventana("2028-02-10");
  it("45 días atrás = 27 dic 2027; 165 adelante = 24 jul 2028 (febrero de 29 días)", () => {
    // 10 feb → 10 ene (31) → 27 dic (14) = 45; 10 feb → 10 mar (29) → 10 abr (31) → 10 may (30) → 10 jun (31) → 10 jul (30) → 24 jul (14) = 165
    expect(VB).toEqual({ inicio: "2027-12-27", fin: "2028-07-24", dias: 210 });
  });
  it("x(29 feb 2028) = 64 días = 30,48 %; marcas desde «ene 2028»", () => {
    expect(x("2028-02-29", VB)).toBeCloseTo(pct(64), 6);
    const m = marcasMes(VB);
    expect(m[0]).toMatchObject({ iso: "2028-01-01", etiqueta: "ene 2028" });
    expect(m.map((k) => k.iso).at(-1)).toBe("2028-07-01");
  });
});
