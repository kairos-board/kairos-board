// E3 · Gantt de D2 (W19, C16): casos C37, C38, C39 y C40 de h1-web.md §11.2, más la estructura de §6.3 y
// ux-tablero.md §11.1–§11.2 (franjas, etiquetas de pista, bloques, banderines, ficha, panel, línea de hoy y leyenda).
// Lo que fijó el autor para E3: más aire vertical y horizontal; leyenda plegada al pie; línea de hoy por encima,
// sin punto, que sobresale abajo con «Hoy». La píldora de siguiente tarea va aparte (gantt-pildora.test.tsx).
//
// Los aria-label siguen el formato del prototipo (proto/direccion-d2.html, trackRow):
//   «‹proyecto›[ · pista ‹pista›], ‹hito›: D de T tareas, P %. ‹Estado›, vence|venció el ‹d de mes›[, fecha firme].
//    Va del ‹desde› al ‹hasta›.[ Estimación: faltan N días y lleva menos de la mitad.][ Es el siguiente hito.]»
// Datos y cálculos a mano: test/datos/gantt-ejemplo.ts. Hoy = 2026-12-16, 15:00 local.
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { HistoryDay } from "@kairos-board/api/contract";
import { board, proyecto, vistoHace } from "../datos/fabricas";
import { HISTORIAS_G, IDG, ORDEN_GANTT, riegoG, snapHuertoLimite, tableroGantt } from "../datos/gantt-ejemplo";
import { snapshotDeRoadmaps } from "../datos/lector";
import { textosCss } from "./css";
import { montarApp } from "./app";
import { diferida, instalarEntorno, json, servidorFalso, type Llamada } from "./ayuda";

const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s  ]+/g, " ").trim();

// ---------- aria-label esperados (calculados a mano; ver la cabecera) ----------
const ARIA = {
  // inicio = primer día del historial (4 nov); H1 desde = inicio; vencido → «venció».
  riegoH1: "Riego Fino, H1 — Sensores: 1 de 2 tareas, 50 %. Vencido, venció el 5 de diciembre. Va del 4 de noviembre al 5 de diciembre. Es el siguiente hito.",
  // desde = fecha del hito anterior (5 dic), porque 5 dic < 20 dic.
  riegoH2: "Riego Fino, H2 — Panel: 0 de 1 tareas, 0 %. En riesgo, vence el 20 de diciembre. Va del 5 de diciembre al 20 de diciembre.",
  webH1: "Tienda Ceiba · pista Web, H1 — Carrito: 1 de 4 tareas, 20 %. A tiempo, vence el 20 de enero. Va del 30 de noviembre al 20 de enero. Es el siguiente hito.",
  // firme, 14 días (16 dic → 30 dic) y 33 % < 50 → estimación (W18).
  pagosH0:
    "Tienda Ceiba · pista Pagos, H0 — Pasarela: 1 de 3 tareas, 33 %. A tiempo, vence el 30 de diciembre, fecha firme. Va del 1 de noviembre al 30 de diciembre. Estimación: faltan 14 días y lleva menos de la mitad. Es el siguiente hito.",
  // historial vacío → inicio = día local del alta (2026-11-10T15:00Z = 10 nov, 09:00 en UTC−6).
  tesisH2: "Tesis Sismo, H2 — Capítulo 3: 1 de 2 tareas, 50 %. A tiempo, vence el 15 de febrero. Va del 10 de noviembre al 15 de febrero. Es el siguiente hito.",
  // inactivo (en pausa): sin estimación y sin «Es el siguiente hito».
  bitacoraH1: "Bitácora Local, H1 — Exportar: 0 de 2 tareas, 0 %. A tiempo, vence el 28 de diciembre, fecha firme. Va del 5 de noviembre al 28 de diciembre.",
};

// ---------- montaje ----------
function historiaPor(dias: Record<string, HistoryDay[]>) {
  return (l: Llamada) => {
    const id = l.path.split("/")[4]!;
    return json({ project_id: id, days: dias[id] ?? [] });
  };
}

async function montarGantt(b = tableroGantt(), historias: Record<string, HistoryDay[]> = HISTORIAS_G) {
  const s = servidorFalso({ "GET /api/v1/board": () => json(b), "GET /api/v1/projects/:id/history": historiaPor(historias) });
  instalarEntorno(s.fetch);
  const r = montarApp();
  await screen.findByRole("heading", { level: 1 });
  const conSnapshot = b.projects.filter((p) => p.snapshot !== null).length;
  await waitFor(() => expect(s.llamadas.filter((l) => l.path.endsWith("/history")).length).toBe(conSnapshot));
  await screen.findByRole("heading", { name: "Línea de tiempo" });
  return { s, r };
}

/** Monta el tablero de ejemplo y espera a que el Gantt use ya el historial (inicio de Tienda = 1 nov). */
async function montarConHistorial() {
  const m = await montarGantt();
  await waitFor(() => expect(within(gantt()).getByRole("button", { name: ARIA.pagosH0 })).toBeTruthy());
  return m;
}

// ---------- consultas ----------
function gantt(): HTMLElement {
  const h = screen.getByRole("heading", { name: "Línea de tiempo" });
  const s = h.closest("section");
  if (!s) throw new Error("el encabezado «Línea de tiempo» no está dentro de una <section>");
  return s as HTMLElement;
}

function lista(): HTMLElement {
  return within(gantt()).getByRole("list", { name: /^Proyectos en la línea de tiempo\. Hoy es 16 de diciembre\.$/ });
}

/** Franjas = hijos directos de la lista con role listitem (o <li>). */
function franjas(): HTMLElement[] {
  return [...lista().children].filter((e) => e.getAttribute("role") === "listitem" || e.tagName === "LI") as HTMLElement[];
}

function franja(nombre: string): HTMLElement {
  const f = franjas().find((x) => norm(x.textContent).includes(nombre));
  if (!f) throw new Error(`no hay franja de ${nombre}`);
  return f;
}

/** Bloques de hito = botones con aria-expanded. */
function bloques(raiz: HTMLElement = gantt()): HTMLButtonElement[] {
  return [...raiz.querySelectorAll("button[aria-expanded]")] as HTMLButtonElement[];
}

function bloque(nombre: string): HTMLButtonElement {
  return within(gantt()).getByRole("button", { name: nombre }) as HTMLButtonElement;
}

/** El elemento más externo cuyo texto es exactamente `texto` (p. ej. el banderín «30 dic» con su reloj sin texto). */
function porTextoExacto(raiz: HTMLElement, texto: string): HTMLElement[] {
  const internos = [...raiz.querySelectorAll<HTMLElement>("*")].filter(
    (e) => norm(e.textContent) === texto && ![...e.children].some((c) => norm(c.textContent) === texto),
  );
  return internos.map((e) => {
    let x = e;
    while (x.parentElement && x.parentElement !== raiz && norm(x.parentElement.textContent) === texto) x = x.parentElement;
    return x;
  });
}

function banderin(f: HTMLElement, fecha: string): HTMLElement {
  const xs = porTextoExacto(f, fecha).filter((e) => e.closest("button") === null);
  expect(xs, `banderines «${fecha}»`).toHaveLength(1);
  return xs[0]!;
}

function esVisible(el: Element): boolean {
  for (let e: Element | null = el; e; e = e.parentElement) {
    if (e.hasAttribute("hidden")) return false;
    const st = (e as HTMLElement).style;
    if (st && (st.display === "none" || st.visibility === "hidden")) return false;
  }
  return true;
}

/** ¿Hay en pantalla un elemento visible con este texto (fuera de los aria-label)? */
function textoVisible(t: string): boolean {
  return [...document.querySelectorAll("body *")].some((e) => norm(e.textContent).includes(t) && esVisible(e));
}

// ---------- CSS (para comprobar aire y línea de hoy sin acoplarse a nombres de clase) ----------
interface Regla {
  selectores: string[];
  decl: Record<string, string>;
}
function reglasCss(): Regla[] {
  const out: Regla[] = [];
  for (const texto of textosCss()) {
    const css = texto.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const decl: Record<string, string> = {};
      for (const d of m[2]!.split(";")) {
        const i = d.indexOf(":");
        if (i > 0) decl[d.slice(0, i).trim().toLowerCase()] = d.slice(i + 1).trim();
      }
      out.push({ selectores: m[1]!.split(",").map((x: string) => x.trim()).filter(Boolean), decl });
    }
  }
  return out;
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Reglas cuyo último compuesto incluye alguna clase del elemento. `pseudo`: incluir ::before/::after. */
function reglasDe(el: Element, pseudo = false): Regla[] {
  const clases = [...el.classList];
  return reglasCss().filter((r) =>
    r.selectores.some(
      (s) => (pseudo || !s.includes("::")) && clases.some((c) => new RegExp(`\\.${esc(c)}(?![\\w-])[^\\s>+~]*$`).test(s)),
    ),
  );
}
function rem(v: string | undefined): number {
  if (!v) return NaN;
  const m = /^(-?[\d.]+)(rem|px)$/.exec(v.trim());
  if (!m) return NaN;
  return m[2] === "px" ? Number(m[1]) / 16 : Number(m[1]);
}
function tokenEscala(nombre: string): string | undefined {
  for (const r of reglasCss()) if (r.decl[nombre] !== undefined) return r.decl[nombre];
  return undefined;
}
function ancestrosEnSeccion(el: Element): Element[] {
  const out: Element[] = [];
  const sec = gantt();
  for (let e: Element | null = el; e && e !== sec; e = e.parentElement) out.push(e);
  return out;
}

// =====================================================================================

describe("W19 ubicación y franjas del Gantt", () => {
  it("la sección «Línea de tiempo» va entre el encabezado y «Para hoy» (h1-web.md §6.2)", async () => {
    await montarGantt();
    const h1 = screen.getByRole("heading", { level: 1 });
    const tl = screen.getByRole("heading", { name: "Línea de tiempo" });
    const ph = screen.getByRole("heading", { name: /^Para hoy$/ });
    expect(h1.compareDocumentPosition(tl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tl.compareDocumentPosition(ph) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("una franja por proyecto con snapshot, en el orden C13, con los inactivos al final; sin el que no tiene envío", async () => {
    await montarGantt();
    const fs = franjas();
    expect(fs).toHaveLength(4);
    const nombres = fs.map((f) => ORDEN_GANTT.find((n) => norm(f.textContent).includes(n)) ?? "?");
    expect(nombres).toEqual(ORDEN_GANTT);
    expect(norm(lista().textContent)).not.toContain("Huerto Urbano");
  });

  it("cada franja lleva el color del proyecto; la del proyecto en pausa usa var(--old) (§5.9)", async () => {
    await montarGantt();
    for (const n of ["Riego Fino", "Tienda Ceiba", "Tesis Sismo"]) {
      const estilos = [franja(n), ...franja(n).querySelectorAll("[style]")].map((e) => e.getAttribute("style") ?? "").join(" ");
      expect(estilos, n).toMatch(/var\(--p[1-8]\)/);
    }
    const pausa = [franja("Bitácora Local"), ...franja("Bitácora Local").querySelectorAll("[style]")].map((e) => e.getAttribute("style") ?? "").join(" ");
    expect(pausa).toContain("var(--old)");
    expect(pausa).not.toMatch(/var\(--p[1-8]\)/);
  });

  it("2 pistas: «40 % · 2 pistas» y una etiqueta por fila: «pista Web · 43 %» y «pista Pagos · 33 %» (§11.1)", async () => {
    await montarGantt();
    const t = norm(franja("Tienda Ceiba").textContent);
    expect(t).toMatch(/40 % · 2 pistas/);
    expect(t).toContain("pista Web · 43 %");
    expect(t).toContain("pista Pagos · 33 %");
  });

  it("una sola pista: sin etiqueta «pista» y sin «· N pistas»", async () => {
    await montarGantt();
    const t = norm(franja("Riego Fino").textContent);
    expect(t).not.toMatch(/\bpista\b/);
    expect(t).not.toMatch(/pistas/);
  });

  it("con 2 pistas la etiqueta del bloque dice «Web · H0» / «Pagos · H0»; con una, solo el id", async () => {
    await montarConHistorial();
    expect(norm(bloque(ARIA.pagosH0).textContent)).toContain("Pagos · H0");
    expect(norm(bloque(ARIA.webH1).textContent)).toContain("Web · H1");
    const riego = norm(bloque(ARIA.riegoH1).textContent);
    expect(riego).toContain("H1");
    expect(riego).not.toContain("·");
  });
});

describe("C37 bloques de hito: un <button> por bloque con el aria-label del prototipo", () => {
  it("7 bloques con fecha en el orden del archivo; el hito sin fecha no es bloque", async () => {
    await montarConHistorial();
    const bs = bloques(lista());
    expect(bs).toHaveLength(7); // Riego 2 + Tienda 3 + Tesis 1 + Bitácora 1
    expect(bs.every((b) => b.tagName === "BUTTON" && b.getAttribute("aria-expanded") === "false")).toBe(true);
    expect(bs.map((b) => norm(b.getAttribute("aria-label"))).filter((l) => !l.includes("Cumplido"))).toEqual([
      ARIA.riegoH1,
      ARIA.riegoH2,
      ARIA.webH1,
      ARIA.pagosH0,
      ARIA.tesisH2,
      ARIA.bitacoraH1,
    ]);
  });

  it("el hito cumplido dice «Cumplido» y su tramo «Va del 1 de noviembre al 30 de noviembre.»", async () => {
    await montarConHistorial();
    const met = bloques(franja("Tienda Ceiba")).find((b) => (b.getAttribute("aria-label") ?? "").includes("H0 — Catálogo"))!;
    const l = norm(met.getAttribute("aria-label"));
    expect(l.startsWith("Tienda Ceiba · pista Web, H0 — Catálogo: 2 de 2 tareas, 100 %. Cumplido,")).toBe(true);
    expect(l).toContain("Va del 1 de noviembre al 30 de noviembre.");
    expect(l).not.toContain("Es el siguiente hito");
  });

  it("relleno = percent del snapshot (pctCss): 33 %, 100 % y 0 %", async () => {
    await montarConHistorial();
    const conEstilo = (b: HTMLElement) => [b, ...b.querySelectorAll("[style]")].map((e) => e.getAttribute("style") ?? "").join(" ");
    expect(conEstilo(bloque(ARIA.pagosH0))).toMatch(/(^|[^\d.])33%/);
    expect(conEstilo(bloque(ARIA.bitacoraH1))).toMatch(/(^|[^\d.])0%/);
    const met = bloques(franja("Tienda Ceiba")).find((b) => (b.getAttribute("aria-label") ?? "").includes("H0 — Catálogo"))!;
    expect(conEstilo(met)).toMatch(/100%/);
  });

  it("→ y ← mueven el foco entre bloques (también de una franja a la siguiente); en los extremos se queda", async () => {
    const user = userEvent.setup();
    await montarConHistorial();
    const bs = bloques(lista());
    act(() => bs[0]!.focus());
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(bs[1]);
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(bs[2]); // primer bloque de Tienda Ceiba
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(bs[1]);
    act(() => bs[0]!.focus());
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(bs[0]);
    act(() => bs[6]!.focus());
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(bs[6]);
  });
});

describe("W19 banderines de fecha y poste de inicio (§11.1)", () => {
  it("cada bloque termina en su banderín: Tienda muestra «30 nov», «20 ene» y «30 dic»", async () => {
    await montarConHistorial();
    const f = franja("Tienda Ceiba");
    for (const d of ["30 nov", "20 ene", "30 dic"]) expect(() => banderin(f, d), d).not.toThrow();
  });

  it("el primero de cada pista lleva «desde ‹fecha›» (primer push): dos en Tienda, «desde 4 nov» en Riego", async () => {
    await montarConHistorial();
    expect(porTextoExacto(franja("Tienda Ceiba"), "desde 1 nov")).toHaveLength(2);
    expect(porTextoExacto(franja("Riego Fino"), "desde 4 nov")).toHaveLength(1);
    expect(porTextoExacto(franja("Tesis Sismo"), "desde 10 nov")).toHaveLength(1);
  });

  it("la fecha firme se marca en su banderín (subrayado doble); la no firme no", async () => {
    await montarConHistorial();
    const marca = (el: HTMLElement) => el.matches('[class*="firm"], [data-firme]') || el.querySelector('[class*="firm"], [data-firme]') !== null;
    expect(marca(banderin(franja("Tienda Ceiba"), "30 dic"))).toBe(true);
    expect(marca(banderin(franja("Tienda Ceiba"), "20 ene"))).toBe(false);
  });

  it("«+1 hito sin fecha» en Tesis Sismo (H3 — Capítulo 4)", async () => {
    await montarConHistorial();
    expect(norm(franja("Tesis Sismo").textContent)).toContain("+1 hito sin fecha");
  });
});

describe("C40 reloj del «en riesgo» anticipado en el banderín (W18, §11.4)", () => {
  it("Pagos H0 (firme, 14 días, 33 %): reloj en el banderín «30 dic» y «Estimación: …» en el aria-label", async () => {
    await montarConHistorial();
    expect(banderin(franja("Tienda Ceiba"), "30 dic").querySelector("svg")).not.toBeNull();
    expect(norm(bloque(ARIA.pagosH0).getAttribute("aria-label"))).toContain("Estimación: faltan 14 días y lleva menos de la mitad.");
  });

  it("sin reloj en un hito no firme («20 ene») ni en uno firme de un proyecto en pausa («28 dic»)", async () => {
    await montarConHistorial();
    expect(banderin(franja("Tienda Ceiba"), "20 ene").querySelector("svg")).toBeNull();
    expect(banderin(franja("Bitácora Local"), "28 dic").querySelector("svg")).toBeNull();
    expect(norm(bloque(ARIA.bitacoraH1).getAttribute("aria-label"))).not.toContain("Estimación");
  });

  it("el reloj no cambia el estado: Pagos H0 sigue «A tiempo»", async () => {
    await montarConHistorial();
    expect(norm(bloque(ARIA.pagosH0).getAttribute("aria-label"))).toContain("A tiempo, vence el 30 de diciembre");
  });
});

describe("C39 hito vencido: retraso hasta hoy", () => {
  it("Riego H1 (5 dic): elemento con «11 días de retraso» en title; el bloque dice «Vencido»", async () => {
    await montarConHistorial();
    const f = franja("Riego Fino");
    const retraso = f.querySelectorAll('[title*="días de retraso"]');
    expect(retraso).toHaveLength(1);
    expect(retraso[0]!.getAttribute("title")).toMatch(/\b11 días de retraso\b/); // 5 dic → 16 dic
    expect(norm(bloque(ARIA.riegoH1).getAttribute("aria-label"))).toContain("Vencido, venció el 5 de diciembre");
  });

  it("solo los vencidos llevan retraso: H2 en riesgo y los demás proyectos, ninguno", async () => {
    await montarConHistorial();
    for (const n of ["Tienda Ceiba", "Tesis Sismo", "Bitácora Local"]) {
      expect(franja(n).querySelectorAll('[title*="retraso"]'), n).toHaveLength(0);
    }
  });

  it("el panel del vencido muestra el chip «Vencido · 5 dic»", async () => {
    const user = userEvent.setup();
    await montarConHistorial();
    await user.click(bloque(ARIA.riegoH1));
    const panel = within(gantt()).getByRole("region", { name: "Tareas de H1 — Sensores, Riego Fino" });
    expect(norm(panel.textContent)).toMatch(/Vencido · 5 dic/);
  });
});

describe("W19 el estado de cada hito es exactamente deadline.status", () => {
  it("día límite exacto: el snapshot (hoy 15 dic) dice on_time para el 15 dic; con el navegador en el 16 sigue «A tiempo», sin retraso", async () => {
    const huerto = proyecto({ id: IDG.huerto, name: "Huerto Urbano", snapshot: snapHuertoLimite, last_seen_at: vistoHace(1), created_at: "2026-11-01T15:00:00.000Z" });
    await montarGantt(board([huerto]), { [IDG.huerto]: [] });
    const l = "Huerto Urbano, H0 — Semillero: 1 de 3 tareas, 33 %. A tiempo, vence el 15 de diciembre. Va del 1 de noviembre al 15 de diciembre. Es el siguiente hito.";
    expect(bloque(l)).toBeTruthy();
    expect(franja("Huerto Urbano").querySelectorAll('[title*="retraso"]')).toHaveLength(0);
  });

  it("Riego H2 hereda «En riesgo» de la cascada del lector, aunque su fecha aún no pasa", async () => {
    await montarConHistorial();
    expect(norm(bloque(ARIA.riegoH2).getAttribute("aria-label"))).toContain("En riesgo, vence el 20 de diciembre");
  });
});

describe("W19 ficha al pasar el cursor o con el foco", () => {
  it("foco en Pagos H0: pista, hito, avance, estado con «(firme)», inicio y estimación; al salir se oculta", async () => {
    await montarConHistorial();
    const b = bloque(ARIA.pagosH0);
    expect(textoVisible("Empieza el 1 nov, día del primer push.")).toBe(false);
    act(() => b.focus());
    await waitFor(() => expect(textoVisible("Empieza el 1 nov, día del primer push.")).toBe(true));
    for (const t of [
      "Tienda Ceiba · pista Pagos",
      "H0 — Pasarela",
      "1 de 3 tareas · 33 % del peso",
      "A tiempo: vence el 30 de diciembre (firme)",
      "Estimación: faltan 14 días y lleva menos de la mitad.",
    ]) {
      expect(textoVisible(t), t).toBe(true);
    }
    act(() => b.blur());
    await waitFor(() => expect(textoVisible("Empieza el 1 nov, día del primer push.")).toBe(false));
  });

  it("cursor sobre Web H1: «Empieza al terminar el hito anterior (30 nov).»", async () => {
    const user = userEvent.setup();
    await montarConHistorial();
    await user.hover(bloque(ARIA.webH1));
    await waitFor(() => expect(textoVisible("Empieza al terminar el hito anterior (30 nov).")).toBe(true));
    await user.unhover(bloque(ARIA.webH1));
    await waitFor(() => expect(textoVisible("Empieza al terminar el hito anterior (30 nov).")).toBe(false));
  });

  it("sin historial, la ficha dice de dónde sale el inicio: «Empieza el 10 nov, día del alta del proyecto.» (DW12)", async () => {
    await montarConHistorial();
    act(() => bloque(ARIA.tesisH2).focus());
    await waitFor(() => expect(textoVisible("Empieza el 10 nov, día del alta del proyecto.")).toBe(true));
  });

  it("vencido: «Vencido: venció el 5 de diciembre»", async () => {
    await montarConHistorial();
    act(() => bloque(ARIA.riegoH1).focus());
    await waitFor(() => expect(textoVisible("Vencido: venció el 5 de diciembre")).toBe(true));
  });
});

describe("C37 panel de tareas: clic o Enter lo abren; Esc lo cierra y devuelve el foco", () => {
  it("clic en Pagos H0 (detail full): aria-expanded=true y las 3 tareas; la hecha, marcada", async () => {
    const user = userEvent.setup();
    await montarConHistorial();
    const b = bloque(ARIA.pagosH0);
    await user.click(b);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    const panel = within(gantt()).getByRole("region", { name: "Tareas de H0 — Pasarela, Tienda Ceiba" });
    const t = norm(panel.textContent);
    for (const tarea of ["Cuenta de pruebas", "Webhook de pago confirmado", "Reembolsos"]) expect(t).toContain(tarea);
    expect(t).toContain("1 de 3 tareas · 33 % del peso");
    expect(t).toContain("Tienda Ceiba · pista Pagos");
    const hecha = within(panel).getByText("Cuenta de pruebas");
    // decisión E2: las hechas van tachadas (<s>/<del>) o con el prefijo «Hecha»
    expect(hecha.closest("s, del") !== null || /Hecha/.test(hecha.closest("li")?.textContent ?? "")).toBe(true);
  });

  it("Enter con el foco en el bloque lo abre; Esc desde dentro del panel lo cierra y el foco vuelve al bloque", async () => {
    const user = userEvent.setup();
    await montarConHistorial();
    const b = bloque(ARIA.webH1);
    act(() => b.focus());
    await user.keyboard("{Enter}");
    expect(b.getAttribute("aria-expanded")).toBe("true");
    const panel = within(gantt()).getByRole("region", { name: "Tareas de H1 — Carrito, Tienda Ceiba" });
    act(() => within(panel).getByRole("button", { name: "Cerrar" }).focus());
    await user.keyboard("{Escape}");
    expect(within(gantt()).queryByRole("region", { name: /^Tareas de/ })).toBeNull();
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(b);
  });

  it("«Cerrar» del panel también devuelve el foco; un segundo clic en el bloque lo cierra; solo hay un panel abierto", async () => {
    const user = userEvent.setup();
    await montarConHistorial();
    const a = bloque(ARIA.riegoH1);
    const b = bloque(ARIA.pagosH0);
    await user.click(a);
    await user.click(b);
    expect(within(gantt()).getAllByRole("region", { name: /^Tareas de/ })).toHaveLength(1);
    expect(a.getAttribute("aria-expanded")).toBe("false");
    await user.click(b);
    expect(within(gantt()).queryByRole("region", { name: /^Tareas de/ })).toBeNull();
    await user.click(a);
    await user.click(within(gantt()).getByRole("button", { name: "Cerrar" }));
    expect(document.activeElement).toBe(a);
  });

  it("detail summary (Tesis Sismo): explica que solo llega el resumen y cómo pasar a \"detail\": \"full\"", async () => {
    const user = userEvent.setup();
    await montarConHistorial();
    await user.click(bloque(ARIA.tesisH2));
    const panel = within(gantt()).getByRole("region", { name: "Tareas de H2 — Capítulo 3, Tesis Sismo" });
    const t = norm(panel.textContent);
    expect(t).toContain("manda solo el resumen");
    expect(t).toContain("1 de 2");
    expect(t).toContain('"detail": "full"');
    expect(t).toContain("kairos push");
    expect(t).not.toContain("Revisión bibliográfica"); // summary no trae tareas
  });
});

describe("W19 línea de hoy: por encima, sin punto, sobresale abajo con «Hoy»", () => {
  /** El elemento más interno con el texto «Hoy», fuera de la leyenda (su padre es la capa de hoy). */
  function etiquetaHoy(): HTMLElement {
    const xs = [...gantt().querySelectorAll<HTMLElement>("*")].filter(
      (e) =>
        norm(e.textContent) === "Hoy" &&
        ![...e.children].some((c) => norm(c.textContent) === "Hoy") &&
        e.closest("details") === null &&
        e.closest("h1, h2, h3") === null,
    );
    expect(xs, "etiqueta «Hoy» fuera de la leyenda").toHaveLength(1);
    return xs[0]!;
  }

  it("una sola etiqueta «Hoy», decorativa (aria-hidden), en x = X_HOY (21,43 %)", async () => {
    await montarConHistorial();
    const hoy = etiquetaHoy();
    expect(hoy.closest('[aria-hidden="true"]')).not.toBeNull();
    const estilos = [hoy, ...ancestrosEnSeccion(hoy)].map((e) => e.getAttribute("style") ?? "").join(" ");
    expect(estilos).toMatch(/21\.42/); // 45 / 210 × 100 = 21,428571…
  });

  it("va en una capa fuera de las franjas y después de la última (se pinta encima y queda abajo)", async () => {
    await montarConHistorial();
    const hoy = etiquetaHoy();
    expect(lista().contains(hoy)).toBe(false);
    const ultima = franjas().at(-1)!;
    expect(ultima.compareDocumentPosition(hoy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("CSS: la capa de hoy tiene z-index ≥ 5 y queda bajo la columna fija de nombres (sticky con z mayor)", async () => {
    await montarConHistorial();
    const capa = etiquetaHoy().parentElement!;
    const zCapa = Math.max(...reglasDe(capa).map((r) => Number(r.decl["z-index"])).filter(Number.isFinite));
    expect(zCapa).toBeGreaterThanOrEqual(5);
    const zSticky = reglasCss()
      .filter((r) => r.decl["position"] === "sticky")
      .map((r) => Number(r.decl["z-index"]))
      .filter(Number.isFinite);
    expect(Math.max(...zSticky)).toBeGreaterThan(zCapa);
  });

  it("CSS: la línea es de 3 px en var(--today) y no tiene punto (ningún radio de 50 % ni círculo en ella o sus pseudoelementos)", async () => {
    await montarConHistorial();
    const capa = etiquetaHoy().parentElement!;
    const linea = [...capa.children].find((c) => c !== etiquetaHoy() && norm(c.textContent) === "");
    expect(linea, "elemento de la línea, hermano de «Hoy»").toBeTruthy();
    const rs = reglasDe(linea!);
    expect(rs.some((r) => r.decl["width"] === "3px")).toBe(true);
    expect(rs.some((r) => (r.decl["background"] ?? r.decl["background-color"] ?? "").includes("var(--today)"))).toBe(true);
    for (const r of reglasDe(linea!, true)) {
      expect(r.decl["border-radius"] ?? "", r.selectores.join(", ")).not.toMatch(/50%|999/);
    }
    expect(linea!.children).toHaveLength(0);
  });
});

describe("C38 leyenda plegada al pie del Gantt", () => {
  it("<details> sin open, con «Leyenda», después de las franjas", async () => {
    await montarConHistorial();
    const ds = gantt().querySelectorAll("details");
    expect(ds).toHaveLength(1);
    const d = ds[0]!;
    expect(d.hasAttribute("open")).toBe(false);
    expect(norm(d.querySelector("summary")?.textContent)).toBe("Leyenda");
    expect(lista().compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(d.contains(lista())).toBe(false);
  });

  it("explica estados con palabra, retraso, hoy y la estimación; al pulsar «Leyenda» se abre", async () => {
    const user = userEvent.setup();
    await montarConHistorial();
    const d = gantt().querySelector("details")!;
    const t = norm(d.textContent);
    for (const p of ["Vencido", "En riesgo", "A tiempo", "Cumplido", "Días de retraso", "Hoy", "estimación", "siguiente"]) {
      expect(t, p).toContain(p);
    }
    await user.click(within(d).getByText("Leyenda"));
    expect(d.hasAttribute("open")).toBe(true);
  });
});

describe("W19 más aire: vertical entre proyectos y horizontal en la línea de tiempo (§11.2, pedido del autor)", () => {
  it("horizontal: el interior tiene min-width ≥ 72 rem y un contenedor se desplaza en x (móvil)", async () => {
    await montarConHistorial();
    const anc = ancestrosEnSeccion(lista());
    const minW = anc.flatMap((e) => reglasDe(e).map((r) => rem(r.decl["min-width"]))).filter(Number.isFinite);
    expect(Math.max(...minW)).toBeGreaterThanOrEqual(72);
    const scroll = anc.some((e) => reglasDe(e).some((r) => /auto|scroll/.test(r.decl["overflow-x"] ?? r.decl["overflow"] ?? "")));
    expect(scroll).toBe(true);
  });

  it("vertical: las franjas se separan con var(--lane-gap) (≥ 1,1 rem) y la fila sale de var(--row-h)", async () => {
    await montarConHistorial();
    expect(rem(tokenEscala("--lane-gap"))).toBeGreaterThanOrEqual(1.1);
    const f = franjas()[1]!;
    const usaGap =
      reglasDe(f).some((r) => /var\(--lane-gap\)/.test(r.decl["margin-top"] ?? r.decl["margin"] ?? "")) ||
      reglasDe(lista()).some((r) => /var\(--lane-gap\)/.test(r.decl["gap"] ?? r.decl["row-gap"] ?? ""));
    expect(usaGap).toBe(true);
    const fila = bloque(ARIA.pagosH0).parentElement!;
    expect(reglasDe(fila).some((r) => /var\(--row-h\)/.test(r.decl["height"] ?? r.decl["min-height"] ?? ""))).toBe(true);
  });

  it("entre hitos hay un hueco de var(--gap-ms) (≥ 8 px) que pone el CSS", async () => {
    await montarConHistorial();
    expect(rem(tokenEscala("--gap-ms"))).toBeGreaterThanOrEqual(0.5);
    const b = bloque(ARIA.pagosH0);
    const enCss = reglasDe(b).some((r) => Object.values(r.decl).some((v) => v.includes("var(--gap-ms)")));
    expect(enCss).toBe(true);
  });
});

describe("W22 el Gantt no espera al historial (DW12)", () => {
  it("con el historial pendiente usa la fecha de alta; al llegar, el primer día del historial", async () => {
    const pendiente = diferida<Response>();
    const s = servidorFalso({
      "GET /api/v1/board": () => json(board([riegoG])),
      "GET /api/v1/projects/:id/history": () => pendiente.promesa,
    });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByRole("heading", { name: "Línea de tiempo" });
    // alta 2026-11-02T15:00Z → 2 nov local
    const antes = "Riego Fino, H1 — Sensores: 1 de 2 tareas, 50 %. Vencido, venció el 5 de diciembre. Va del 2 de noviembre al 5 de diciembre. Es el siguiente hito.";
    await waitFor(() => expect(bloque(antes)).toBeTruthy());
    act(() => bloque(antes).focus());
    await waitFor(() => expect(textoVisible("Empieza el 2 nov, día del alta del proyecto.")).toBe(true));
    await act(async () => pendiente.resolver(json({ project_id: IDG.riego, days: HISTORIAS_G[IDG.riego] })));
    await waitFor(() => expect(bloque(ARIA.riegoH1)).toBeTruthy());
  });
});

describe("W20 textos del snapshot en el Gantt: solo texto, Unicode intacto", () => {
  it("un hito con «<b>» y emoji se muestra literal y no crea elementos", async () => {
    const snap = snapshotDeRoadmaps("Kiosco Ñandú", [
      { file: "ROADMAP.md", texto: "---\nproyecto: Kiosco Ñandú\n---\n\n# ROADMAP\n\n## H0 — Señal <b>ñandú</b> 🌱 [límite 2027-01-10]\n- [ ] Instalar el letrero\n" },
    ]);
    const p = proyecto({ id: IDG.faro, name: "Kiosco Ñandú", snapshot: snap, last_seen_at: vistoHace(1), created_at: "2026-11-01T15:00:00.000Z" });
    await montarGantt(board([p]), { [IDG.faro]: [] });
    const l = "Kiosco Ñandú, H0 — Señal <b>ñandú</b> 🌱: 0 de 1 tareas, 0 %. A tiempo, vence el 10 de enero. Va del 1 de noviembre al 10 de enero. Es el siguiente hito.";
    expect(bloque(l)).toBeTruthy();
    expect([...gantt().querySelectorAll("b")].some((e) => e.textContent === "ñandú")).toBe(false);
  });
});
