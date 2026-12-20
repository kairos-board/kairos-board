// E3 · Píldora de siguiente tarea en el Gantt (W19, ux-tablero.md §11.1 «Bloques bajo los hitos», h1-web.md §5.10).
// El autor pidió revisar estos bloques después del espaciado, así que van en su propio archivo: se ponen en verde
// en una segunda pasada, sin bloquear gantt.test.tsx.
//
// aria-label del prototipo (trackRow): «[Esperando a terceros. ]‹K› en ‹proyecto›[ · pista ‹pista›]: ‹texto›.
// Abre las tareas de ‹id del hito destino›.», con K = «Siguiente» | «Mientras tanto» | «Esperando a terceros» |
// «En pausa · al volver». Datos: test/datos/gantt-ejemplo.ts. Hoy = 2026-12-16.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { HistoryDay } from "@kairos-board/api/contract";
import { board, proyecto, vistoHace } from "../datos/fabricas";
import { HISTORIAS_G, IDG, snapFaro, tableroGantt } from "../datos/gantt-ejemplo";
import { textosCss } from "./css";
import { montarApp } from "./app";
import { instalarEntorno, json, servidorFalso, type Llamada } from "./ayuda";

const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s  ]+/g, " ").trim();

async function montar(b = tableroGantt(), historias: Record<string, HistoryDay[]> = HISTORIAS_G) {
  const s = servidorFalso({
    "GET /api/v1/board": () => json(b),
    "GET /api/v1/projects/:id/history": (l: Llamada) => json({ project_id: l.path.split("/")[4], days: historias[l.path.split("/")[4]!] ?? [] }),
  });
  instalarEntorno(s.fetch);
  montarApp();
  await screen.findByRole("heading", { name: "Línea de tiempo" });
}

function gantt(): HTMLElement {
  return screen.getByRole("heading", { name: "Línea de tiempo" }).closest("section") as HTMLElement;
}

/** Píldoras = botones del Gantt sin aria-expanded (los bloques de hito sí lo llevan). */
function pildoras(): HTMLButtonElement[] {
  const lista = within(gantt()).getByRole("list", { name: /^Proyectos en la línea de tiempo/ });
  return [...lista.querySelectorAll("button:not([aria-expanded])")] as HTMLButtonElement[];
}

const P = {
  riego: "Siguiente en Riego Fino: Calibrar el sensor de humedad. Abre las tareas de H1.",
  web: "Siguiente en Tienda Ceiba · pista Web: Resumen de compra. Abre las tareas de H1.",
  pagos: "Siguiente en Tienda Ceiba · pista Pagos: Webhook de pago confirmado. Abre las tareas de H0.",
  // task null + meanwhile → «mientras tanto», destino = hito del meanwhile (H3, sin fecha).
  tesis: "Esperando a terceros. Mientras tanto en Tesis Sismo: Redactar la metodología. Abre las tareas de H3.",
  // inactivo → «en pausa · al volver» con next.task.
  bitacora: "En pausa · al volver en Bitácora Local: Exportar a CSV. Abre las tareas de H1.",
};

describe("W19 píldora «siguiente ›»: una por pista con siguiente hito (o en pausa)", () => {
  it("5 píldoras en el orden de las franjas, con el aria-label del prototipo", async () => {
    await montar();
    await waitFor(() => expect(pildoras()).toHaveLength(5));
    expect(pildoras().map((p) => norm(p.getAttribute("aria-label")))).toEqual([P.riego, P.web, P.pagos, P.tesis, P.bitacora]);
  });

  it("el texto visible lleva la palabra «siguiente» y la tarea; nunca está dentro de un bloque de hito", async () => {
    await montar();
    const p = await within(gantt()).findByRole("button", { name: P.pagos });
    const t = norm(p.textContent);
    expect(t).toMatch(/siguiente/i);
    expect(t).toContain("Webhook de pago confirmado");
    expect(p.closest("button[aria-expanded]")).toBeNull();
    // los hitos nunca llevan la palabra «siguiente» (§11.1)
    for (const b of gantt().querySelectorAll("button[aria-expanded]")) expect(norm(b.textContent)).not.toMatch(/siguiente/i);
  });

  it("«mientras tanto» muestra la tarea del otro hito; «en pausa · al volver» la del proyecto pausado", async () => {
    await montar();
    expect(norm((await within(gantt()).findByRole("button", { name: P.tesis })).textContent)).toMatch(/mientras tanto.*Redactar la metodología/i);
    expect(norm(within(gantt()).getByRole("button", { name: P.bitacora }).textContent)).toMatch(/en pausa · al volver.*Exportar a CSV/i);
  });

  it("solo externas pendientes y sin «mientras tanto» → «esperando a terceros» con las dos, unidas con « y »", async () => {
    const faro = proyecto({ id: IDG.faro, name: "Revista Faro", snapshot: snapFaro, last_seen_at: vistoHace(1), created_at: "2026-11-01T15:00:00.000Z" });
    await montar(board([faro]), {});
    await waitFor(() => expect(pildoras()).toHaveLength(1));
    const l = norm(pildoras()[0]!.getAttribute("aria-label"));
    // El prototipo pasa los nombres a minúsculas; h1-web.md §5.10 solo dice «unido con « y »». Se compara sin mayúsculas.
    expect(l.toLowerCase()).toBe("esperando a terceros en revista faro: respuesta del comité y visto bueno de la editora. abre las tareas de h0.");
  });

  it("clic en la píldora abre el panel de su hito (Web H1)", async () => {
    const user = userEvent.setup();
    await montar();
    await user.click(await within(gantt()).findByRole("button", { name: P.web }));
    expect(within(gantt()).getByRole("region", { name: "Tareas de H1 — Carrito, Tienda Ceiba" })).toBeTruthy();
    const bloque = within(gantt()).getByRole("button", { name: /^Tienda Ceiba · pista Web, H1 — Carrito:/ });
    expect(bloque.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("W19 forma de la píldora (CSS): redonda y con tallo; «mientras tanto» sin tallo", () => {
  function reglas(): { sel: string; decl: string }[] {
    return textosCss().flatMap((texto) =>
      [...texto.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m) =>
        m[1]!.split(",").map((x: string) => ({ sel: x.trim(), decl: m[2]! })),
      ),
    );
  }

  it("la clase de la píldora tiene border-radius: 999px y un pseudoelemento con height: var(--stem) (el tallo)", async () => {
    await montar();
    const p = await within(gantt()).findByRole("button", { name: P.web });
    const clases = [...p.classList];
    expect(clases.length).toBeGreaterThan(0);
    const de = (pseudo: boolean) =>
      reglas().filter((r) => clases.some((c) => new RegExp(`\\.${c}(?![\\w-])`).test(r.sel)) && r.sel.includes("::") === pseudo);
    expect(de(false).some((r) => /border-radius:\s*999px/.test(r.decl))).toBe(true);
    expect(de(true).some((r) => /var\(--stem\)/.test(r.decl))).toBe(true);
  });

  it("la de «mientras tanto» se distingue en el DOM de la de «siguiente» (clase o atributo propio para quitar el tallo)", async () => {
    await montar();
    const sig = await within(gantt()).findByRole("button", { name: P.web });
    const mw = within(gantt()).getByRole("button", { name: P.tesis });
    const firma = (e: Element) => [...e.attributes].filter((a) => a.name !== "style" && a.name !== "aria-label" && a.name !== "title").map((a) => `${a.name}=${a.value}`).sort().join(" ");
    expect(firma(mw)).not.toBe(firma(sig));
  });
});
