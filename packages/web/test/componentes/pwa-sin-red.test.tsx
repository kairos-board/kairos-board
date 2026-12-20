// E4, copia sin red con la app montada (recortable; h1-web.md §4.6, W25, M1). Huecos que no cubre sesion.test.tsx.
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StorageEnMemoria } from "../datos/falsos";
import { tableroEjemplo } from "../datos/tablero-ejemplo";
import { montarApp } from "./app";
import { COPIA, instalarEntorno, json, servidorFalso } from "./ayuda";

const caeLaRed = () => {
  throw new TypeError("Failed to fetch");
};
const copia = (guardadaEn: string) => JSON.stringify({ v: 1, guardadaEn, board: tableroEjemplo() });

describe("la copia se escribe solo con datos frescos del servidor", () => {
  it("tras un board_ok guarda { v: 1, guardadaEn: ahora, board } sin historiales", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch);
    montarApp();
    await waitFor(() => expect(localStorage.getItem(COPIA)).not.toBeNull());
    const c = JSON.parse(localStorage.getItem(COPIA)!);
    expect(c.v).toBe(1);
    expect(Number.isNaN(Date.parse(c.guardadaEn))).toBe(false);
    expect(Object.keys(c).sort()).toEqual(["board", "guardadaEn", "v"]);
    expect(c.board.projects).toHaveLength(tableroEjemplo().projects.length);
  });

  it("en sin_red no reescribe la copia: la fecha de guardado sigue siendo la original", async () => {
    const vieja = "2026-12-10T15:00:00.000Z";
    localStorage.setItem(COPIA, copia(vieja));
    const s = servidorFalso({ "GET /api/v1/board": caeLaRed });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/Sin conexión/);
    await new Promise((r) => setTimeout(r, 20));
    expect(JSON.parse(localStorage.getItem(COPIA)!).guardadaEn).toBe(vieja);
    expect(document.body.textContent).toMatch(/10 dic/);
  });

  it("sin sesión (401) no se escribe ninguna copia", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json({ error: { code: "no_session", message: "x" } }, 401) });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByRole("link", { name: /Entrar con GitHub/ });
    expect(localStorage.getItem(COPIA)).toBeNull();
  });

  it("si la cuota no deja guardar, el tablero se ve igual y no hay aviso", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch);
    const lleno = new StorageEnMemoria();
    lleno.setItem = (k: string) => {
      if (k === COPIA) throw new DOMException("lleno", "QuotaExceededError");
    };
    vi.stubGlobal("localStorage", lleno);
    montarApp();
    await waitFor(() => expect(document.body.textContent).toContain("Riego Fino"));
    expect(document.body.textContent).not.toMatch(/Sin conexión|cuota|almacenamiento/i);
    expect(lleno.getItem(COPIA)).toBeNull();
  });
});

describe("la copia solo sustituye a la red cuando la red falla", () => {
  it("timeout + copia → sin_red con la fecha de la copia", async () => {
    localStorage.setItem(COPIA, copia("2026-12-16T15:00:00.000Z"));
    const s = servidorFalso({ "GET /api/v1/board": () => { throw new DOMException("Tiempo agotado", "TimeoutError"); } });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/Sin conexión/);
    expect(document.body.textContent).toMatch(/16 dic.*09:00/);
  });

  it("copia de 29 días sigue valiendo sin red; la franja nombra «Sin conexión · datos cargados el»", async () => {
    // AHORA de las pruebas es 2026-12-16T21:00Z; 29 días antes: 2026-11-17T21:00Z
    localStorage.setItem(COPIA, copia("2026-11-17T21:00:00.000Z"));
    const s = servidorFalso({ "GET /api/v1/board": caeLaRed });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/Sin conexión/);
    expect(document.body.textContent).toMatch(/Sin conexión · datos cargados el/);
  });

  it("copia con otra cuenta: el aviso no promete la sesión de otra persona (el tablero es el de la copia)", async () => {
    localStorage.setItem(COPIA, JSON.stringify({ v: 1, guardadaEn: "2026-12-16T15:00:00.000Z", board: tableroEjemplo("otro-dev") }));
    const s = servidorFalso({ "GET /api/v1/board": caeLaRed });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/Sin conexión/);
    expect(document.body.textContent).toContain("otro-dev");
  });
});
