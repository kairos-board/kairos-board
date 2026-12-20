// FR1, FR2, FR7: frase del día (h1-web-frase.md F2, F6). indice = diasDesdeEpoch(hoy) mod N.
import { describe, expect, it } from "vitest";
import { fraseDelDia } from "../../src/logica/frase";
import { FRASES } from "../../src/textos";

const dias = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const BANCO = [
  { texto: "«A»", autor: "X" },
  { texto: "«B»", autor: null },
  { texto: "«C»", autor: "Z" },
];
const sumar = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

describe("FR1 fraseDelDia es determinista", () => {
  it("la misma fecha da la misma frase", () => {
    expect(fraseDelDia("2026-12-16", BANCO)).toEqual(fraseDelDia("2026-12-16", BANCO));
  });

  it("índice = días desde epoch mod N", () => {
    for (const f of ["2026-12-16", "2026-12-17", "1970-01-01", "1970-01-04", "2030-06-30"]) {
      expect(fraseDelDia(f, BANCO)).toEqual(BANCO[dias(f) % 3]);
    }
  });

  it("fechas consecutivas recorren el banco en orden y vuelven al inicio tras N días", () => {
    const base = "2026-12-16";
    const i0 = dias(base) % 3;
    for (let k = 0; k < 7; k++) expect(fraseDelDia(sumar(base, k), BANCO)).toEqual(BANCO[(i0 + k) % 3]);
    expect(fraseDelDia(sumar(base, 3), BANCO)).toEqual(fraseDelDia(base, BANCO));
  });

  it("devuelve texto y autor (null si no hay)", () => {
    const r = fraseDelDia("1970-01-02", BANCO); // día 1 → índice 1
    expect(r).toEqual({ texto: "«B»", autor: null });
  });

  it("con el banco real: índice = días mod N", () => {
    expect(fraseDelDia("2026-12-16", FRASES)).toEqual(FRASES[dias("2026-12-16") % FRASES.length]);
  });
});

describe("FR2 cambios de mes, de año y bisiestos", () => {
  it.each([
    ["2026-12-31", "2027-01-01"],
    ["2026-01-31", "2026-02-01"],
    ["2028-02-28", "2028-02-29"],
    ["2028-02-29", "2028-03-01"],
    ["2027-02-28", "2027-03-01"],
  ])("%s → %s avanzan exactamente un índice", (a, b) => {
    const ia = BANCO.indexOf(fraseDelDia(a, BANCO));
    const ib = BANCO.indexOf(fraseDelDia(b, BANCO));
    expect(ia).toBe(dias(a) % 3);
    expect(ib).toBe((ia + 1) % 3);
  });
});

describe("FR7 el banco de frases", () => {
  it("hay frases", () => expect(FRASES.length).toBeGreaterThan(0));
  it.each(FRASES.map((f, i) => [i + 1, f] as const))("frase %i: no vacía, ≤ 220 y con comillas «»", (_i, f) => {
    expect(f.texto.trim()).not.toBe("");
    expect(f.texto.length).toBeLessThanOrEqual(220);
    expect(f.texto.startsWith("«")).toBe(true);
    expect(f.texto.endsWith("»")).toBe(true);
    if (f.autor !== null) expect(f.autor.trim()).not.toBe("");
  });
});
