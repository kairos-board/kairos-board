import { describe, expect, it } from "vitest";
import { MARGEN_FICHA, posicionFicha } from "../../src/logica/gantt";

const vista = { w: 1000, h: 800 };
const ficha = { w: 200, h: 100 };

describe("posicionFicha (§5.10)", () => {
  it("cabe arriba: alineada al borde izquierdo del botón, 8 px encima", () => {
    expect(posicionFicha({ left: 300, top: 400, width: 40, height: 20 }, ficha, vista)).toEqual({ left: 300, top: 400 - 100 - MARGEN_FICHA });
  });
  it("no cabe arriba: 8 px debajo del botón", () => {
    expect(posicionFicha({ left: 300, top: 50, width: 40, height: 20 }, ficha, vista)).toEqual({ left: 300, top: 50 + 20 + MARGEN_FICHA });
  });
  it("recortada por la derecha para no salir de la vista", () => {
    expect(posicionFicha({ left: 950, top: 400, width: 40, height: 20 }, ficha, vista).left).toBe(1000 - 200 - MARGEN_FICHA);
  });
  it("nunca a menos de 8 px del borde izquierdo", () => {
    expect(posicionFicha({ left: -30, top: 400, width: 40, height: 20 }, ficha, vista).left).toBe(MARGEN_FICHA);
  });
});
