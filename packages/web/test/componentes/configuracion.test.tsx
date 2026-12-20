// E2 · Configuración mínima (W17, C34, C35), nombre del saludo (W8, L42) y colores de proyecto (W16, C32, C33).
// Textos: ux-tablero.md §12.6. Reglas: h1-web.md §4.5, §5.9 y §6.4; h1-web-e1-correcciones.md (decisiones del
// 2026-12-17: el saludo va de 1 a 40 puntos de código y un carácter de control da error en el campo) y el encargo
// de E2 (el nombre del saludo se RECORTA a 40, como L42).
// Los cambios de nombre y color se aplican al cerrar el cajón (ux §12.6). Hoy = 2026-12-16, 15:00 local.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { board, hito, pista, proyecto, snapshot, vistoHace } from "../datos/fabricas";
import { ID, tableroEjemplo } from "../datos/tablero-ejemplo";
import { montarApp } from "./app";
import { instalarEntorno, json, PREFS, servidorFalso } from "./ayuda";

const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s  ]+/g, " ").trim();
const PALETA = ["Cobalto", "Ciruela", "Petróleo", "Violeta", "Cobre", "Pizarra", "Frambuesa", "Océano"];

// Vectores de h1-web.md §5.9: estos 4 ids en este orden del board → colores 4, 3, 6, 1.
const V = ["p_abcdefghijklmnop", "p_qrstuvwxyz234567", "p_mnbvcxzlkjhgfdsa", "p_poiuytrewq765432"] as const;
const NOMBRES_V = ["Proyecto Alfa", "Proyecto Beta", "Proyecto Gama", "Proyecto Delta"];
const ESPERADOS_V = [4, 3, 6, 1];

function tableroVectores() {
  return board(
    V.map((id, i) =>
      proyecto({
        id,
        name: NOMBRES_V[i]!,
        last_seen_at: vistoHace(1),
        snapshot: snapshot({ name: NOMBRES_V[i]!, tracks: [pista({ milestones: [hito({ id: "H0", name: "Base" })], task: `Tarea ${i + 1}` })] }),
      }),
    ),
  );
}

async function montar(b = tableroEjemplo()) {
  const s = servidorFalso({ "GET /api/v1/board": () => json(b) });
  instalarEntorno(s.fetch);
  const r = montarApp();
  await waitFor(() => expect(document.getElementById(`tarjeta-${b.projects[0]!.id}`)).not.toBeNull());
  return { s, r };
}

function dialogosAbiertos(): HTMLDialogElement[] {
  return [...document.querySelectorAll<HTMLDialogElement>("dialog")].filter((d) => d.open || d.hasAttribute("open"));
}

async function abrirConfig(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getAllByRole("button", { name: /Configura/i })[0]!);
  await waitFor(() => expect(dialogosAbiertos().length).toBeGreaterThan(0));
  return dialogosAbiertos()[0]!;
}

async function cerrarConfig(user: ReturnType<typeof userEvent.setup>, d: HTMLDialogElement) {
  await user.click(within(d).getByRole("button", { name: /^Cerrar$/ }));
  await waitFor(() => expect(dialogosAbiertos()).toHaveLength(0));
}

function prefs(): Record<string, unknown> {
  return JSON.parse(localStorage.getItem(PREFS) ?? "{}");
}

/** Valor de --pc de la tarjeta (en ella o en el primer descendiente que lo fije). */
function pcDe(id: string): string | null {
  const t = document.getElementById(`tarjeta-${id}`);
  if (!t) throw new Error(`no hay tarjeta-${id}`);
  for (const el of [t, ...t.querySelectorAll<HTMLElement>("[style]")]) {
    const m = /--pc:\s*([^;]+)/.exec(el.getAttribute("style") ?? "");
    if (m) return m[1]!.trim();
  }
  return null;
}

/** Grupo de 8 radios de un proyecto: el fieldset/radiogroup cuyo texto (leyenda) nombra el proyecto. */
function grupoColores(d: HTMLElement, nombre: string): HTMLElement {
  const candidatos = [...d.querySelectorAll<HTMLElement>('fieldset, [role="radiogroup"], [role="group"]')].filter(
    (g) => g.querySelectorAll('input[type="radio"]').length === 8 && norm(g.textContent).includes(nombre),
  );
  if (candidatos.length === 0) throw new Error(`no hay grupo de colores para ${nombre}`);
  return candidatos[candidatos.length - 1]!;
}

function campoNombre(d: HTMLElement): HTMLInputElement {
  return within(d).getByLabelText(/Nombre en el saludo/) as HTMLInputElement;
}

describe("C34 abrir la configuración (W17, ux §12.6)", () => {
  it("<dialog> abierto con la figura «Cómo se lee…», saludo, colores, gestión, «Salir» y «Volver a lo predeterminado»", async () => {
    await montar();
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    const t = norm(d.textContent);
    expect(t).toContain("Cómo se lee un proyecto en la línea de tiempo");
    // decisión tomada: la figura es un <figure> (es una imagen estática con su texto)
    expect(d.querySelector("figure")).not.toBeNull();
    expect(t).toContain("Relleno = lo hecho; rayado = lo que falta.");
    expect(t).toContain("La píldora redonda «siguiente ›» es la próxima tarea, no un hito.");
    expect(campoNombre(d)).toBeTruthy();
    expect(t).toContain("Por defecto, tu login de GitHub.");
    expect(within(d).getByRole("button", { name: /Usar el login de GitHub/ })).toBeTruthy();
    expect(t).toContain("Cada proyecto empieza con un color que sale de su id, así que es el mismo en todos tus dispositivos. Cámbialo aquí; puedes repetir colores.");
    expect(within(d).getByRole("button", { name: /Otra combinación al azar/ })).toBeTruthy();
    expect(within(d).getByRole("button", { name: /Crear proyecto/ })).toBeTruthy();
    expect(within(d).getByRole("button", { name: /^Salir$/ })).toBeTruthy();
    expect(within(d).getByRole("button", { name: /Volver a lo predeterminado/ })).toBeTruthy();
    expect(t).toContain("Devuelve el nombre del saludo y los colores a los de fábrica, y vuelve a mostrar las notas que descartaste.");
  });

  it("no hay interruptores del diagrama ni módulos (el único checkbox es el de la frase del día)", async () => {
    await montar();
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    expect(d.querySelectorAll('input[type="checkbox"], [role="switch"]')).toHaveLength(1);
    expect(norm(d.textContent)).not.toMatch(/módulo|Agregar módulos|Configurar el diagrama/i);
  });

  it("una fila de colores por proyecto: 8 radios nativos con el nombre del color en aria-label", async () => {
    await montar();
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    for (const nombre of ["Riego Fino", "Tienda Ceiba", "Tesis Sismo", "Huerto Urbano", "Bitácora Local"]) {
      const g = grupoColores(d, nombre);
      const radios = [...g.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
      expect(radios.map((r) => r.getAttribute("aria-label"))).toEqual(PALETA);
      expect(radios.filter((r) => r.checked)).toHaveLength(1);
    }
  });
});

describe("W8 + L42 nombre del saludo en la configuración", () => {
  it("el placeholder es el login; escribir «Ana» y cerrar → «Buenas tardes, Ana.» y se guarda con el login", async () => {
    await montar();
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    const campo = campoNombre(d);
    expect(campo.getAttribute("placeholder")).toBe("ana-dev");
    await user.type(campo, "Ana");
    await cerrarConfig(user, d);
    await screen.findByText("Buenas tardes, Ana.");
    expect(prefs()).toMatchObject({ v: 1, login: "ana-dev", nombre: "Ana" });
  });

  it("espacios a los lados se recortan: «  Ana  » → «Ana»", async () => {
    await montar();
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    campoNombre(d).focus();
    await user.paste("  Ana  ");
    await cerrarConfig(user, d);
    await screen.findByText("Buenas tardes, Ana.");
    expect(prefs().nombre).toBe("Ana");
  });

  it("41 caracteres → se recorta a 40 (L42)", async () => {
    await montar();
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    campoNombre(d).focus();
    await user.paste("a".repeat(41));
    await cerrarConfig(user, d);
    await screen.findByText(`Buenas tardes, ${"a".repeat(40)}.`);
    expect(prefs().nombre).toBe("a".repeat(40));
  });

  it("40 puntos de código astrales (80 unidades UTF-16) caben enteros: se cuenta por puntos de código", async () => {
    await montar();
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    campoNombre(d).focus();
    await user.paste("𝒜".repeat(41));
    await cerrarConfig(user, d);
    await waitFor(() => expect(prefs().nombre).toBe("𝒜".repeat(40)));
    expect(document.body.textContent).toContain(`Buenas tardes, ${"𝒜".repeat(40)}.`);
  });

  it("un carácter de control → error en el campo (aria-invalid + aria-describedby) y no se guarda ni cambia el saludo", async () => {
    await montar();
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    const campo = campoNombre(d);
    campo.focus();
    await user.paste("An\u0007a");
    await user.tab();
    await waitFor(() => expect(campo.getAttribute("aria-invalid")).toBe("true"));
    const ids = (campo.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
    const textos = ids.map((i) => norm(document.getElementById(i)?.textContent)).filter(Boolean);
    expect(textos.length).toBeGreaterThan(0);
    // el error no repite el valor crudo con el carácter de control
    for (const t of textos) expect(t).not.toMatch(/\p{Cc}/u);
    // cerrar (si el cajón lo permite) no aplica el nombre inválido
    const cerrar = within(d).queryByRole("button", { name: /^Cerrar$/ });
    if (cerrar) await user.click(cerrar);
    await screen.findByText("Buenas tardes, ana-dev.");
    expect(prefs().nombre).toBeUndefined();
    expect(document.body.textContent).not.toContain("An\u0007a");
  });

  it("«Usar el login de GitHub» quita el nombre: vuelve «Buenas tardes, ana-dev.» y prefs sin nombre", async () => {
    localStorage.setItem(PREFS, JSON.stringify({ v: 1, login: "ana-dev", nombre: "Ana" }));
    await montar();
    await screen.findByText("Buenas tardes, Ana.");
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    expect(campoNombre(d).value).toBe("Ana");
    await user.click(within(d).getByRole("button", { name: /Usar el login de GitHub/ }));
    expect(campoNombre(d).value).toBe("");
    await cerrarConfig(user, d);
    await screen.findByText("Buenas tardes, ana-dev.");
    expect(prefs().nombre).toBeUndefined();
  });

  it("vaciar el campo equivale a usar el login", async () => {
    localStorage.setItem(PREFS, JSON.stringify({ v: 1, login: "ana-dev", nombre: "Ana" }));
    await montar();
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    await user.clear(campoNombre(d));
    await cerrarConfig(user, d);
    await screen.findByText("Buenas tardes, ana-dev.");
    expect(prefs().nombre).toBeUndefined();
  });
});

describe("C32 colores por defecto deterministas (W16)", () => {
  it("vectores de §5.9: --pc = var(--p4), var(--p3), var(--p6), var(--p1); iguales en un segundo montaje", async () => {
    const { r } = await montar(tableroVectores());
    const primero = V.map((id) => pcDe(id));
    expect(primero).toEqual(ESPERADOS_V.map((n) => `var(--p${n})`));
    r.unmount();
    await montar(tableroVectores());
    expect(V.map((id) => pcDe(id))).toEqual(primero);
  });

  it("el radio marcado de cada proyecto es su color por defecto (Violeta, Petróleo, Pizarra, Cobalto)", async () => {
    await montar(tableroVectores());
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    const marcados = NOMBRES_V.map((n) => grupoColores(d, n).querySelector<HTMLInputElement>('input[type="radio"]:checked')?.getAttribute("aria-label"));
    expect(marcados).toEqual(ESPERADOS_V.map((n) => PALETA[n - 1]));
  });
});

describe("C33 elegir colores, con repetición (W16)", () => {
  it("«Cobre» para dos proyectos → los dos con var(--p5) y guardado en prefs.colores", async () => {
    await montar(tableroVectores());
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    await user.click(within(grupoColores(d, "Proyecto Alfa")).getByRole("radio", { name: "Cobre" }));
    await user.click(within(grupoColores(d, "Proyecto Beta")).getByRole("radio", { name: "Cobre" }));
    await cerrarConfig(user, d);
    await waitFor(() => expect(pcDe(V[0])).toBe("var(--p5)"));
    expect(pcDe(V[1])).toBe("var(--p5)");
    // los demás conservan su color por defecto
    expect(pcDe(V[2])).toBe("var(--p6)");
    expect(pcDe(V[3])).toBe("var(--p1)");
    const c = prefs().colores as Record<string, number>;
    expect(c[V[0]]).toBe(5);
    expect(c[V[1]]).toBe(5);
    expect(prefs().login).toBe("ana-dev");
  });

  it("todos del mismo color (libertad total): los 4 en «Océano»", async () => {
    await montar(tableroVectores());
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    for (const n of NOMBRES_V) await user.click(within(grupoColores(d, n)).getByRole("radio", { name: "Océano" }));
    await cerrarConfig(user, d);
    await waitFor(() => expect(V.map((id) => pcDe(id))).toEqual(V.map(() => "var(--p8)")));
  });

  it("el color elegido se mantiene al volver a montar", async () => {
    const { r } = await montar(tableroVectores());
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    await user.click(within(grupoColores(d, "Proyecto Gama")).getByRole("radio", { name: "Frambuesa" }));
    await cerrarConfig(user, d);
    await waitFor(() => expect(pcDe(V[2])).toBe("var(--p7)"));
    r.unmount();
    await montar(tableroVectores());
    expect(pcDe(V[2])).toBe("var(--p7)");
  });

  it("un proyecto en pausa guarda el color elegido pero su tarjeta sigue en var(--old)", async () => {
    await montar();
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    await user.click(within(grupoColores(d, "Bitácora Local")).getByRole("radio", { name: "Cobre" }));
    await cerrarConfig(user, d);
    await waitFor(() => expect((prefs().colores as Record<string, number> | undefined)?.[ID.bitacora]).toBe(5));
    expect(pcDe(ID.bitacora)).toBe("var(--old)");
  });

  it("«Otra combinación al azar» guarda un color 1–8 para cada proyecto, sin repetir con ≤ 8, y las tarjetas lo usan", async () => {
    await montar(tableroVectores());
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    await user.click(within(d).getByRole("button", { name: /Otra combinación al azar/ }));
    await cerrarConfig(user, d);
    await waitFor(() => expect(prefs().colores).toBeDefined());
    const c = prefs().colores as Record<string, number>;
    for (const id of V) expect(Number.isInteger(c[id]) && c[id]! >= 1 && c[id]! <= 8).toBe(true);
    expect(new Set(V.map((id) => c[id])).size).toBe(4);
    await waitFor(() => expect(V.map((id) => pcDe(id))).toEqual(V.map((id) => `var(--p${c[id]})`)));
  });
});

describe("C35 «Volver a lo predeterminado» (W17, ux §12.6)", () => {
  it("borra nombre, colores y notas vistas; avisa en la línea de estado; la sesión sigue", async () => {
    localStorage.setItem(
      PREFS,
      JSON.stringify({ v: 1, login: "ana-dev", nombre: "Ana", colores: { [V[0]]: 5 }, notasVistas: [`${V[1]}:2026-11-30`] }),
    );
    const { s } = await montar(tableroVectores());
    await screen.findByText("Buenas tardes, Ana.");
    expect(pcDe(V[0])).toBe("var(--p5)");
    const user = userEvent.setup();
    const d = await abrirConfig(user);
    await user.click(within(d).getByRole("button", { name: /Volver a lo predeterminado/ }));
    await waitFor(() => expect(norm(document.body.textContent)).toContain("Listo: nombre, colores y notas volvieron a lo predeterminado."));
    const estado = screen.getAllByRole("status").find((e) => norm(e.textContent).includes("Listo: nombre, colores y notas"));
    expect(estado).toBeDefined();
    const guardadas = localStorage.getItem(PREFS);
    if (guardadas !== null) expect(JSON.parse(guardadas)).toEqual({ v: 1, login: "ana-dev" });
    // la sesión sigue: no hubo logout y el cajón o el tablero siguen a la vista
    expect(s.de("POST", "/api/v1/auth/logout")).toHaveLength(0);
    const cerrar = dialogosAbiertos().length > 0 ? within(dialogosAbiertos()[0]!).queryByRole("button", { name: /^Cerrar$/ }) : null;
    if (cerrar) await user.click(cerrar);
    await screen.findByText("Buenas tardes, ana-dev.");
    await waitFor(() => expect(pcDe(V[0])).toBe("var(--p4)"));
  });
});
