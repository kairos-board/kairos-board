// E4: registrarSW (h1-web.md §7.3): solo en producción y con soporte del navegador.
import { afterEach, describe, expect, it, vi } from "vitest";
import { registrarSW } from "../../src/sw/registrar";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("registrarSW", () => {
  it("en desarrollo no registra nada", () => {
    const register = vi.fn(async () => ({}));
    vi.stubEnv("PROD", false);
    vi.stubGlobal("navigator", { serviceWorker: { register } });
    registrarSW();
    expect(register).not.toHaveBeenCalled();
  });

  it("en producción registra /sw.js con alcance /", () => {
    const register = vi.fn(async () => ({}));
    vi.stubEnv("PROD", true);
    vi.stubGlobal("navigator", { serviceWorker: { register } });
    registrarSW();
    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
  });

  it("sin soporte de service worker no falla", () => {
    vi.stubEnv("PROD", true);
    vi.stubGlobal("navigator", {});
    expect(() => registrarSW()).not.toThrow();
  });

  it("si el registro falla, no hay excepción sin capturar", async () => {
    const register = vi.fn(async () => {
      throw new Error("no");
    });
    vi.stubEnv("PROD", true);
    vi.stubGlobal("navigator", { serviceWorker: { register } });
    expect(() => registrarSW()).not.toThrow();
    await Promise.resolve();
  });
});
