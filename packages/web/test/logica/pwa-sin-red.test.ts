// E4, copia sin red (recortable; h1-web.md §4.6, W25, B4). Huecos que no cubren prefs.test.ts ni salir.test.ts.
import { describe, expect, it } from "vitest";
import { limpiarDispositivo } from "../../src/estado/salir";
import { CLAVE_COPIA, CLAVE_PREFS, CLAVE_TEMA, guardarCopia, leerCopia } from "../../src/prefs/prefs";
import { AHORA, board, proyecto } from "../datos/fabricas";
import { CacheStorageFalso, StorageEnMemoria } from "../datos/falsos";

const b = board([proyecto()]);

describe("guardarCopia", () => {
  it("guarda { v: 1, guardadaEn: ahora ISO, board } y leerCopia la devuelve", () => {
    const s = new StorageEnMemoria();
    guardarCopia(s, b, AHORA);
    const crudo = JSON.parse(s.getItem(CLAVE_COPIA)!);
    expect(Object.keys(crudo).sort()).toEqual(["board", "guardadaEn", "v"]); // sin historiales ni otra cosa
    expect(crudo.v).toBe(1);
    expect(crudo.guardadaEn).toBe(AHORA.toISOString());
    expect(leerCopia(s, AHORA)).toEqual({ board: b, guardadaEn: AHORA.toISOString() });
  });

  it("si no cabe (cuota) no lanza, no deja una copia a medias ni toca las preferencias", () => {
    const s = new StorageEnMemoria();
    s.setItem(CLAVE_PREFS, "{\"v\":1}");
    s.setItem(CLAVE_COPIA, "copia-anterior");
    s.setItem = (k: string) => {
      if (k === CLAVE_COPIA) throw new DOMException("lleno", "QuotaExceededError");
    };
    expect(() => guardarCopia(s, b, AHORA)).not.toThrow();
    expect(s.getItem(CLAVE_COPIA)).toBeNull(); // nunca una copia vieja que parezca reciente
    expect(s.getItem(CLAVE_PREFS)).toBe("{\"v\":1}");
  });

  it("una segunda copia reemplaza a la primera (nueva fecha)", () => {
    const s = new StorageEnMemoria();
    guardarCopia(s, b, AHORA);
    const despues = new Date(AHORA.getTime() + 3_600_000);
    guardarCopia(s, b, despues);
    expect(leerCopia(s, despues)?.guardadaEn).toBe(despues.toISOString());
  });
});

describe("limpiarDispositivo borra la copia y las cachés, conserva preferencias y tema", () => {
  it("con copia, cachés del SW y preferencias", async () => {
    const s = new StorageEnMemoria();
    guardarCopia(s, b, AHORA);
    s.setItem(CLAVE_PREFS, "{\"v\":1}");
    s.setItem(CLAVE_TEMA, "oscuro");
    const caches = new CacheStorageFalso();
    await caches.open("kairos-static-abc");
    await caches.open("otra");
    await limpiarDispositivo({ caches: caches as unknown as CacheStorage, storage: s, session: new StorageEnMemoria() });
    expect(s.getItem(CLAVE_COPIA)).toBeNull();
    expect(await caches.keys()).toEqual([]);
    expect(s.getItem(CLAVE_PREFS)).toBe("{\"v\":1}");
    expect(s.getItem(CLAVE_TEMA)).toBe("oscuro");
  });
});
