// L41, L42, L52 (lectura de la copia) y L54: preferencias locales (h1-web.md §4.5, §4.6, B3, B4).
// Nota: el diseño no dice en qué módulo vive leerCopia; se importa de prefs/prefs.ts junto a CLAVE_COPIA.
import { describe, expect, it } from "vitest";
import {
  CLAVE_COPIA,
  CLAVE_PREFS,
  guardarPrefs,
  leerCopia,
  leerPrefs,
  leerTema,
  normalizarNombre,
} from "../../src/prefs/prefs";
import { board, proyecto } from "../datos/fabricas";
import { StorageEnMemoria } from "../datos/falsos";

const AHORA = new Date("2026-12-16T21:00:00.000Z");
const DIA = 86_400_000;

function conPrefs(valor: unknown): StorageEnMemoria {
  const s = new StorageEnMemoria();
  s.setItem(CLAVE_PREFS, typeof valor === "string" ? valor : JSON.stringify(valor));
  return s;
}

describe("claves", () => {
  it("versionadas", () => {
    expect(CLAVE_PREFS).toBe("kairos.prefs.v1");
    expect(CLAVE_COPIA).toBe("kairos.copia.v1");
  });
});

describe("L41 leerPrefs", () => {
  it("sin nada guardado → {v:1, login}", () => {
    expect(leerPrefs(new StorageEnMemoria(), "ana-dev")).toEqual({ v: 1, login: "ana-dev" });
  });

  it("JSON roto → {v:1, login}", () => {
    expect(leerPrefs(conPrefs("{no es json"), "ana-dev")).toEqual({ v: 1, login: "ana-dev" });
  });

  it("v: 2 → {v:1, login}", () => {
    expect(leerPrefs(conPrefs({ v: 2, login: "ana-dev", nombre: "Ana" }), "ana-dev")).toEqual({ v: 1, login: "ana-dev" });
  });

  it("no es un objeto → {v:1, login}", () => {
    expect(leerPrefs(conPrefs("[1,2]"), "ana-dev")).toEqual({ v: 1, login: "ana-dev" });
    expect(leerPrefs(conPrefs("null"), "ana-dev")).toEqual({ v: 1, login: "ana-dev" });
  });

  it("tipos malos → el campo malo no llega", () => {
    const p = leerPrefs(conPrefs({ v: 1, login: "ana-dev", nombre: 5, notasVistas: "no-lista", colores: "rojo" }), "ana-dev");
    expect(p.v).toBe(1);
    expect(p.login).toBe("ana-dev");
    expect(p.nombre).toBeUndefined();
    expect(Array.isArray(p.notasVistas) || p.notasVistas === undefined).toBe(true);
    expect(p.colores === undefined || (typeof p.colores === "object" && p.colores !== null)).toBe(true);
  });

  it("clave desconocida → se ignora y lo válido se conserva", () => {
    const p = leerPrefs(conPrefs({ v: 1, login: "ana-dev", nombre: "Ana", tema: "cuaderno", futura: true }), "ana-dev");
    expect(p).toMatchObject({ v: 1, login: "ana-dev", nombre: "Ana" });
  });

  it("guardarPrefs + leerPrefs hacen ida y vuelta", () => {
    const s = new StorageEnMemoria();
    const p = { v: 1 as const, login: "ana-dev", nombre: "Ana", colores: { p_abcdefghijklmnop: 5 as const }, notasVistas: ["p_abcdefghijklmnop:2026-11-30"] };
    guardarPrefs(s, p);
    expect(leerPrefs(s, "ana-dev")).toMatchObject(p);
  });

  it("guardarPrefs no lanza si se acaba la cuota", () => {
    const s = new StorageEnMemoria();
    s.setItem = () => {
      throw new DOMException("cuota", "QuotaExceededError");
    };
    expect(() => guardarPrefs(s, { v: 1, login: "ana-dev", nombre: "Ana" })).not.toThrow();
  });

  it("leerTema → cuaderno por defecto (global, sin login)", () => {
    expect(leerTema(new StorageEnMemoria())).toBe("cuaderno");
  });
});

describe("L54 preferencias atadas al login (B3)", () => {
  const s = conPrefs({ v: 1, login: "ana-dev", nombre: "Ana", colores: { p_abcdefghijklmnop: 5 } });
  it("otro usuario no ve las de ana-dev", () => {
    expect(leerPrefs(s, "otro-dev")).toEqual({ v: 1, login: "otro-dev" });
  });
  it("ana-dev ve las suyas", () => {
    expect(leerPrefs(s, "ana-dev")).toMatchObject({ v: 1, login: "ana-dev", nombre: "Ana", colores: { p_abcdefghijklmnop: 5 } });
  });
  it("prefs sin login → por defecto", () => {
    expect(leerPrefs(conPrefs({ v: 1, nombre: "Ana" }), "ana-dev")).toEqual({ v: 1, login: "ana-dev" });
  });
});

describe("L42 normalizarNombre", () => {
  it("recorta espacios", () => {
    expect(normalizarNombre("  Ana  ")).toBe("Ana");
  });
  it("vacío o solo espacios → null (se usa el login)", () => {
    expect(normalizarNombre("")).toBeNull();
    expect(normalizarNombre("   ")).toBeNull();
    expect(normalizarNombre("\t \n")).toBeNull();
  });
  it("41 caracteres → recortado a 40 puntos de código", () => {
    expect(normalizarNombre("a".repeat(41))).toBe("a".repeat(40));
    expect(normalizarNombre("ñ".repeat(41))).toBe("ñ".repeat(40));
    // 𝒜 ocupa 2 unidades UTF-16: se cuentan puntos de código, no unidades
    const r = normalizarNombre("𝒜".repeat(41));
    expect(r).not.toBeNull();
    expect([...r!]).toHaveLength(40);
    expect(r).toBe("𝒜".repeat(40));
  });
  it("40 caracteres → igual", () => {
    expect(normalizarNombre("b".repeat(40))).toBe("b".repeat(40));
  });
  it("con un carácter de control (\\u0007) → sin controles", () => {
    const r = normalizarNombre("An\u0007a");
    expect(r ?? "").not.toMatch(/\p{Cc}/u);
  });
  it("solo controles → null", () => {
    expect(normalizarNombre("\u0007\u0000")).toBeNull();
  });
  it("Unicode normal se conserva", () => {
    expect(normalizarNombre("Zoë Núñez")).toBe("Zoë Núñez");
  });
});

describe("L52 leerCopia con caducidad (B4)", () => {
  const b = board([proyecto()]);
  const copia = (guardadaEn: string, extra: Record<string, unknown> = {}) => {
    const s = new StorageEnMemoria();
    s.setItem(CLAVE_COPIA, JSON.stringify({ v: 1, guardadaEn, board: b, ...extra }));
    return s;
  };

  it("29 días → la copia", () => {
    const g = new Date(AHORA.getTime() - 29 * DIA).toISOString();
    const s = copia(g);
    expect(leerCopia(s, AHORA)).toEqual({ board: b, guardadaEn: g });
    expect(s.getItem(CLAVE_COPIA)).not.toBeNull();
  });

  it("exactamente 30 días → todavía vale (solo «más de 30»)", () => {
    const g = new Date(AHORA.getTime() - 30 * DIA).toISOString();
    expect(leerCopia(copia(g), AHORA)).not.toBeNull();
  });

  it.each([
    ["31 días", () => copia(new Date(AHORA.getTime() - 31 * DIA).toISOString())],
    ["30 días y 1 ms", () => copia(new Date(AHORA.getTime() - 30 * DIA - 1).toISOString())],
    ["JSON roto", () => {
      const s = new StorageEnMemoria();
      s.setItem(CLAVE_COPIA, "{roto");
      return s;
    }],
    ["v: 2", () => copia(new Date(AHORA.getTime() - DIA).toISOString(), { v: 2 })],
    ["guardadaEn en el futuro", () => copia(new Date(AHORA.getTime() + 60_000).toISOString())],
    ["guardadaEn inválida", () => copia("ayer")],
    ["board sin projects", () => copia(new Date(AHORA.getTime() - DIA).toISOString(), { board: { user: { login: "ana-dev" }, server_time: "x" } })],
  ])("%s → null y la copia se borra", (_n, crear) => {
    const s = crear();
    expect(leerCopia(s, AHORA)).toBeNull();
    expect(s.getItem(CLAVE_COPIA)).toBeNull();
  });

  it("sin copia → null", () => {
    expect(leerCopia(new StorageEnMemoria(), AHORA)).toBeNull();
  });
});

describe("FR3 leerPrefs · frase (F3)", () => {
  it("falta → no hay clave frase (se lee como encendida)", () => {
    expect(leerPrefs(conPrefs({ v: 1, login: "ana-dev" }), "ana-dev").frase).toBeUndefined();
  });
  it("false → apagada", () => {
    expect(leerPrefs(conPrefs({ v: 1, login: "ana-dev", frase: false }), "ana-dev").frase).toBe(false);
  });
  it("true se conserva", () => {
    expect(leerPrefs(conPrefs({ v: 1, login: "ana-dev", frase: true }), "ana-dev").frase).toBe(true);
  });
  it.each([["no"], [0], [null], [1], [[]]])("%j se descarta", (v) => {
    const p = leerPrefs(conPrefs({ v: 1, login: "ana-dev", frase: v }), "ana-dev");
    expect(p.frase).toBeUndefined();
  });
});
