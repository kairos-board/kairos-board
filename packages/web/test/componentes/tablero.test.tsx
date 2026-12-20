// Tablero de E1: título y saludo (W8), «Para hoy» (W9), tarjetas (W10), frescura (W11), degradación (W22)
// y renombrar desde la gestión (W7). Casos C12–C21, C41 y C42 de h1-web.md §11.2.
// Textos de estados vacíos: ux-tablero.md §12.2.
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { fraseDelDia } from "../../src/logica/frase";
import { FRASES } from "../../src/textos";
import { board, hito, idDe, pista, proyecto, snapshot } from "../datos/fabricas";
import { bitacora, huerto, ID, riego, tableroEjemplo, tesis } from "../datos/tablero-ejemplo";
import { montarApp } from "./app";
import { instalarEntorno, json, PREFS, servidorFalso } from "./ayuda";

const PCT = (n: number) => new RegExp(`(^|[^0-9])${n}[\\s\\u00a0\\u202f]?%`);

async function montarCon(b: ReturnType<typeof board>, rutasExtra: Parameters<typeof servidorFalso>[0] = {}) {
  const s = servidorFalso({ "GET /api/v1/board": () => json(b), ...rutasExtra });
  instalarEntorno(s.fetch);
  const r = montarApp();
  await screen.findByRole("heading", { level: 1 });
  return { s, r };
}

function tarjeta(id: string): HTMLElement {
  const el = document.getElementById(`tarjeta-${id}`);
  if (!el) throw new Error(`no hay tarjeta-${id}`);
  return el;
}

async function esperarTarjeta(id: string) {
  await waitFor(() => expect(document.getElementById(`tarjeta-${id}`)).not.toBeNull());
  return tarjeta(id);
}

function seccionDe(texto: RegExp): HTMLElement {
  const h = screen.getByRole("heading", { name: texto });
  return (h.closest("section") ?? h.parentElement)! as HTMLElement;
}

// La píldora del Gantt (E3) repite la tarea: se busca solo dentro de «Para hoy».
async function enParaHoy(texto: string) {
  const h = await screen.findByRole("heading", { name: /^Para hoy$/ });
  const sec = (h.closest("section") ?? h.parentElement) as HTMLElement;
  return within(sec).findByText(texto);
}

describe("C13 título, saludo y espacio de la frase (W8)", () => {
  it("h1 «Miércoles 16 de diciembre», «Buenas tardes, ana-dev.» y data-slot=frase con la frase del día", async () => {
    await montarCon(tableroEjemplo());
    await screen.findByText("Buenas tardes, ana-dev.");
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent?.trim()).toBe("Miércoles 16 de diciembre");
    const frase = document.querySelector('[data-slot="frase"]');
    expect(frase).not.toBeNull();
    // h1-web-frase.md F1/F2: encendida por defecto, trae la frase de hoy (2026-12-16) del banco
    expect(frase!.textContent).toContain(fraseDelDia("2026-12-16", FRASES).texto);
  });

  it("a las 09:00 locales dice «Buenos días»", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch, { ahora: new Date("2026-12-16T15:00:00.000Z") });
    montarApp();
    await screen.findByText("Buenos días, ana-dev.");
  });

  it("el título usa la fecha local: 05:30 UTC del 17 sigue siendo el 16", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch, { ahora: new Date("2026-12-17T05:30:00.000Z") });
    montarApp();
    await screen.findByText("Buenas noches, ana-dev.");
    expect(screen.getByRole("heading", { level: 1 }).textContent?.trim()).toBe("Miércoles 16 de diciembre");
  });
});

describe("C14 nombre del saludo guardado (W8)", () => {
  it("«Buenas tardes, Ana.» y se mantiene al volver a montar", async () => {
    localStorage.setItem(PREFS, JSON.stringify({ v: 1, login: "ana-dev", nombre: "Ana" }));
    const { r } = await montarCon(tableroEjemplo());
    await screen.findByText("Buenas tardes, Ana.");
    r.unmount();
    montarApp();
    await screen.findByText("Buenas tardes, Ana.");
  });
});

describe("C15 «Para hoy» y «Si te queda tiempo» (W9)", () => {
  it("muestra el primero por urgencia con su tarea, contexto, chip y antigüedad; luego los 3 siguientes", async () => {
    await montarCon(tableroEjemplo());
    await enParaHoy("Calibrar el sensor de humedad");
    const paraHoy = seccionDe(/^Para hoy$/);
    const t = paraHoy.textContent ?? "";
    expect(t).toContain("Calibrar el sensor de humedad");
    expect(t).toContain("Riego Fino");
    expect(t).toMatch(/H1|Sensores/);
    expect(t).toContain("·");
    expect(t).toMatch(/Vencido/);
    expect(t).toMatch(/hace 3 días/);
    // el encabezado está en español, sin lang="en"
    expect(screen.getByRole("heading", { name: /^Para hoy$/ }).closest('[lang="en"]')).toBeNull();

    const resto = seccionDe(/Si te queda tiempo/);
    const r = resto.textContent ?? "";
    const pos = ["Tienda Ceiba", "Tesis Sismo", "Huerto Urbano"].map((n) => r.indexOf(n));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    expect(r).not.toContain("Bitácora Local");
    expect(within(resto).getAllByRole("listitem")).toHaveLength(3);
  });

  it("«Hoy toca» y «For today» no aparecen", async () => {
    await montarCon(tableroEjemplo());
    await enParaHoy("Calibrar el sensor de humedad");
    expect(document.body.textContent).not.toMatch(/Hoy toca|For today/i);
  });
});

describe("C16 el primero espera a terceros (W9)", () => {
  it("muestra su «mientras tanto» con «Esperando: …»", async () => {
    await montarCon(board([tesis, huerto]));
    await screen.findByRole("heading", { name: /^Para hoy$/ });
    const paraHoy = seccionDe(/^Para hoy$/);
    await waitFor(() => expect(paraHoy.textContent).toContain("Redactar la metodología"));
    expect(paraHoy.textContent).toMatch(/Esperando:\s*Revisión de la asesora/);
  });
});

describe("C17 estados vacíos con hechos (W9; ux-tablero.md §12.2)", () => {
  it("sin proyectos → explica cómo conectar el primero y kairos push", async () => {
    await montarCon(board([]));
    await screen.findByText(/Todavía no hay proyectos\. Conectar el primero toma unos 5 minutos\./);
    expect(document.body.textContent).toContain("kairos push");
    expect(document.body.textContent).toContain("kairos init");
  });

  it("ninguno con snapshot → «Para hoy» espera el primer envío", async () => {
    const nuevo = proyecto({ id: idDe("nuevo"), name: "Proyecto de ejemplo", snapshot: null });
    await montarCon(board([nuevo]));
    await screen.findByText(/Cuando llegue el primer envío, aquí verás la tarea que conviene hacer primero\./);
    expect(document.body.textContent).toContain("Esperando el primer envío");
  });

  it("todos en pausa o terminados → lo dice con hechos", async () => {
    const fin = proyecto({
      id: idDe("fin"),
      name: "Proyecto terminado",
      snapshot: snapshot({ tracks: [pista({ status: "done", milestones: [hito({ complete: true })], nextMilestone: null, task: null })] }),
    });
    await montarCon(board([bitacora, fin]));
    await screen.findByText(/Todos tus proyectos están en pausa o terminados: no hay tareas pendientes con fecha\./);
  });
});

describe("C18 tarjetas con el % y la tarea del snapshot, sin recalcular (W10)", () => {
  it("cada tarjeta muestra exactamente lo del snapshot", async () => {
    await montarCon(tableroEjemplo());
    const r = await esperarTarjeta(ID.riego);
    expect(r.textContent).toMatch(PCT(40));
    expect(r.textContent).toContain("Calibrar el sensor de humedad");

    // 55 % del snapshot aunque los pesos (1 de 3) darían 33
    const t = tarjeta(ID.tienda);
    expect(t.textContent).toMatch(PCT(55));
    expect(t.textContent).toContain("Webhook de pago confirmado");
    expect(t.textContent).toMatch(/firme/);

    const s = tarjeta(ID.tesis);
    expect(s.textContent).toContain("—");
    expect(s.textContent).toContain("Redactar la metodología");
    expect(s.textContent).toContain("Revisión de la asesora");

    const h = tarjeta(ID.huerto);
    expect(h.textContent).toMatch(PCT(10));
    expect(h.textContent).toContain("Comprar semillas");
  });

  it("las tarjetas activas siguen el orden C13", async () => {
    await montarCon(tableroEjemplo());
    await esperarTarjeta(ID.riego);
    const orden = [...document.querySelectorAll('[id^="tarjeta-"]')].map((e) => e.id.replace("tarjeta-", ""));
    expect(orden.slice(0, 4)).toEqual([ID.riego, ID.tienda, ID.tesis, ID.huerto]);
  });

  it("toda la tarjeta enlaza a /proyecto/<id>", async () => {
    await montarCon(tableroEjemplo());
    const t = await esperarTarjeta(ID.tienda);
    const enlace = t.tagName === "A" ? t : t.querySelector("a");
    expect(enlace?.getAttribute("href")).toBe(`/proyecto/${ID.tienda}`);
  });
});

describe("C19 proyecto en pausa (W10)", () => {
  it("va en «En pausa o terminados», al final, sin bajar la opacidad", async () => {
    await montarCon(tableroEjemplo());
    const b = await esperarTarjeta(ID.bitacora);
    const seccion = seccionDe(/En pausa o terminados/);
    expect(seccion.contains(b)).toBe(true);
    expect(tarjeta(ID.huerto).compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(b.style.opacity).toBe("");
    const op = getComputedStyle(b).opacity;
    expect(op === "" || Number.parseFloat(op) >= 1).toBe(true);
    expect(b.textContent).toMatch(/pausa/i);
  });
});

describe("C20 proyecto sin envío (W10)", () => {
  it("«Esperando el primer envío» y kairos push, después de los activos", async () => {
    const nuevo = proyecto({ id: idDe("nuevo"), name: "Proyecto de ejemplo", snapshot: null });
    await montarCon(board([nuevo, riego]));
    const t = await esperarTarjeta(nuevo.id);
    expect(t.textContent).toContain("Esperando el primer envío");
    expect(t.textContent).toContain("kairos push");
    expect(tarjeta(ID.riego).compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("C21 frescura del dato (W11)", () => {
  it("3, 9 y 20 días → fresh, aging y old; la palabra va en el aria-label", async () => {
    await montarCon(tableroEjemplo());
    await esperarTarjeta(ID.riego);
    const fr = (id: string) => tarjeta(id).querySelector("[data-frescura]")?.getAttribute("data-frescura");
    expect(fr(ID.riego)).toBe("fresh");
    expect(fr(ID.tienda)).toBe("aging");
    expect(fr(ID.tesis)).toBe("old");
    expect(fr(ID.bitacora)).toBe("old"); // en pausa siempre old

    const t = tarjeta(ID.tienda);
    expect(t.textContent).toMatch(/datos de hace 9 días/);
    const etiquetas = [t, ...t.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label") ?? "");
    expect(etiquetas.some((l) => /\p{L}+.*datos de hace 9 días/u.test(l))).toBe(true);
  });
});

describe("C41 historiales que tardan (W22)", () => {
  it("tarjetas y «Para hoy» visibles; sin nota de quietud ni frase de avance; sin errores", async () => {
    await montarCon(tableroEjemplo(), { "GET /api/v1/projects/:id/history": () => new Promise<Response>(() => {}) });
    await enParaHoy("Calibrar el sensor de humedad");
    await esperarTarjeta(ID.huerto);
    expect(document.body.textContent).not.toMatch(/sin moverse/);
    expect(document.body.textContent).not.toMatch(/Esta semana hubo avance/);
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });

  it("historiales que fallan → igual, sin aviso visible", async () => {
    await montarCon(tableroEjemplo(), { "GET /api/v1/projects/:id/history": () => json({ error: { code: "internal", message: "x" } }, 500) });
    await enParaHoy("Calibrar el sensor de humedad");
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/historial no cargó/);
  });
});

describe("C42 sin sondeo (W22)", () => {
  it("20 proyectos y 10 minutos después: ≤ 21 llamadas a fetch", async () => {
    const veinte = Array.from({ length: 20 }, (_, i) =>
      proyecto({ id: idDe("proy" + "abcdefghijklmnopqrstuvwxyz"[i]), name: `Proyecto ${i + 1}`, ...(i % 7 === 3 ? { snapshot: null } : {}) }),
    );
    const s = servidorFalso({ "GET /api/v1/board": () => json(board(veinte)) });
    instalarEntorno(s.fetch, { timers: true });
    montarApp();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600_000);
    });
    expect(document.body.textContent).toContain("Proyecto 1");
    expect(s.fetch.mock.calls.length).toBeLessThanOrEqual(21);
    expect(s.de("GET", "/api/v1/board")).toHaveLength(1);
  });
});

describe("C12 renombrar (W7) se ve en la tarjeta", () => {
  it("PATCH y el nombre nuevo en la tarjeta", async () => {
    const renombrado = { ...riego, name: "Riego Preciso" };
    const { s } = await montarCon(tableroEjemplo(), { [`PATCH /api/v1/projects/${ID.riego}`]: () => json({ project: renombrado }) });
    await esperarTarjeta(ID.riego);
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: /Configura/i })[0]!);
    await user.click(await screen.findByRole("button", { name: /Renombrar.*Riego Fino/ }));
    const campo = await screen.findByDisplayValue("Riego Fino");
    await user.clear(campo);
    await user.type(campo, "Riego Preciso");
    await user.click(screen.getByRole("button", { name: /^Guardar$/ }));
    await waitFor(() => expect(s.de("PATCH", `/api/v1/projects/${ID.riego}`)).toHaveLength(1));
    expect(JSON.parse(String(s.de("PATCH", `/api/v1/projects/${ID.riego}`)[0]!.init.body))).toEqual({ name: "Riego Preciso" });
    await waitFor(() => expect(tarjeta(ID.riego).textContent).toContain("Riego Preciso"));
    // sin recargar el board
    expect(s.de("GET", "/api/v1/board")).toHaveLength(1);
  });
});

