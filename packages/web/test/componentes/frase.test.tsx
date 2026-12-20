// FR4, FR5, FR6: frase del día en el encabezado y en la configuración (h1-web-frase.md F1, F4, F5).
// Hoy = 2026-12-16 (ver ayuda.ts). La frase esperada sale de FRASES y fraseDelDia, no de un texto fijo.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { fraseDelDia } from "../../src/logica/frase";
import { FRASES } from "../../src/textos";
import { tableroEjemplo } from "../datos/tablero-ejemplo";
import { montarApp } from "./app";
import { instalarEntorno, json, PREFS, servidorFalso } from "./ayuda";

const HOY = "2026-12-16";
const slot = () => document.querySelector<HTMLElement>('[data-slot="frase"]');
const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s  ]+/g, " ").trim();

async function montar(prefs?: Record<string, unknown>) {
  if (prefs) localStorage.setItem(PREFS, JSON.stringify({ v: 1, login: "ana-dev", ...prefs }));
  const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
  instalarEntorno(s.fetch);
  montarApp();
  await screen.findByText("Buenas tardes, ana-dev.");
}

describe("FR4 frase encendida", () => {
  it("por defecto muestra el texto y el autor de la frase de hoy", async () => {
    await montar();
    const f = fraseDelDia(HOY, FRASES);
    const el = slot();
    expect(el).not.toBeNull();
    expect(norm(el!.textContent)).toContain(norm(f.texto));
    if (f.autor !== null) {
      expect(norm(el!.textContent)).toContain(f.autor);
      expect(el!.querySelector(".autor")?.textContent).toContain(f.autor);
      expect(el!.textContent).toContain("—");
    }
  });

  it("sin autor no aparece «—» ni span.autor (frase 4 del banco, sin autor)", async () => {
    // Se fuerza el día: el reloj falso de ayuda.ts se ajusta para que toque una frase sin autor.
    const dia = (n: number) => new Date(Date.UTC(2026, 11, 16 + n, 20, 0)); // 20:00 UTC = 14:00 local
    let k = 0;
    const hoyDe = (n: number) => new Date(dia(n).getTime() - 6 * 3_600_000).toISOString().slice(0, 10);
    while (fraseDelDia(hoyDe(k), FRASES).autor !== null) k++;
    const esperada = fraseDelDia(hoyDe(k), FRASES);
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch, { ahora: dia(k) });
    montarApp();
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(slot()).not.toBeNull());
    expect(slot()!.textContent).not.toContain("—");
    expect(slot()!.querySelector(".autor")).toBeNull();
    expect(norm(slot()!.textContent)).toContain(norm(esperada.texto));
  });
});

describe("FR5 frase apagada", () => {
  it("no existe data-slot=frase y el saludo sigue", async () => {
    await montar({ frase: false });
    expect(slot()).toBeNull();
    expect(screen.getByText("Buenas tardes, ana-dev.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent?.trim()).toBe("Miércoles 16 de diciembre");
  });
});

describe("FR6 interruptor en la configuración (F4)", () => {
  it("fieldset «Frase del día» con checkbox marcado; al desmarcar guarda frase:false y la oculta sin recargar", async () => {
    await montar();
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: /Configura/i })[0]!);
    const d = await waitFor(() => {
      const x = [...document.querySelectorAll<HTMLDialogElement>("dialog")].find((y) => y.open || y.hasAttribute("open"));
      if (!x) throw new Error("sin diálogo");
      return x;
    });
    const legend = [...d.querySelectorAll("legend")].find((l) => norm(l.textContent) === "Frase del día");
    expect(legend).toBeTruthy();
    expect(legend!.closest("fieldset")).not.toBeNull();
    const caja = within(d).getByRole("checkbox", { name: /Mostrar una frase sobre kairos debajo del saludo/ }) as HTMLInputElement;
    expect(caja.checked).toBe(true);
    expect(slot()).not.toBeNull();
    await user.click(caja);
    await waitFor(() => expect(JSON.parse(localStorage.getItem(PREFS) ?? "{}").frase).toBe(false));
    await waitFor(() => expect(slot()).toBeNull());
    await user.click(caja);
    await waitFor(() => expect(slot()).not.toBeNull());
  });
});
