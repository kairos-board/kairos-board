// Auditoría de E3: casos derivados de h1-web.md §5.10 (reglas de geometriaPista) y §6.3, fuera de los ya cubiertos.
// Hoy del navegador = 2026-12-16 → ventana 2026-11-01 … 2027-05-30. Datos ficticios.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { board, idDe, proyecto, vistoHace } from "../datos/fabricas";
import { snapshotDeRoadmaps } from "../datos/lector";
import { montarApp } from "./app";
import { instalarEntorno, json, servidorFalso } from "./ayuda";

const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s  ]+/g, " ").trim();

function rm(nombre: string, cuerpo: string) {
  return `---\nproyecto: ${nombre}\n---\n\n# ROADMAP — ${nombre}\n\n${cuerpo}`;
}

function proy(nombre: string, id: string, archivos: { file: string; texto: string }[]) {
  return proyecto({
    id: idDe(id),
    name: nombre,
    snapshot: snapshotDeRoadmaps(nombre, archivos),
    last_seen_at: vistoHace(1),
    created_at: "2026-11-01T15:00:00.000Z",
  });
}

async function montar(ps: ReturnType<typeof proy>[]) {
  const s = servidorFalso({
    "GET /api/v1/board": () => json(board(ps)),
    "GET /api/v1/projects/:id/history": (l) => json({ project_id: l.path.split("/")[4], days: [] }),
  });
  instalarEntorno(s.fetch);
  montarApp();
  await screen.findByRole("heading", { name: "Línea de tiempo" });
  return screen.getByRole("heading", { name: "Línea de tiempo" }).closest("section") as HTMLElement;
}

const botones = (g: HTMLElement) => [...g.querySelectorAll("button[aria-expanded]")] as HTMLButtonElement[];

describe("A1 bordes de la ventana (§5.10: «Casos»)", () => {
  it("un hito que vence antes de la ventana no es bloque, pero el siguiente empieza en su fecha", async () => {
    const g = await montar([
      proy("Borde Uno", "bu", [
        { file: "ROADMAP.md", texto: rm("Borde Uno", "## H0 — Viejo [límite 2026-09-01]\n- [x] a\n\n## H1 — Nuevo [límite 2027-01-20]\n- [ ] b\n") },
      ]),
    ]);
    const bs = botones(g);
    expect(bs).toHaveLength(1);
    // H1: desde = fecha de H0 (1 sep < 20 ene)
    expect(bs[0]!.getAttribute("aria-label")).toContain("Va del 1 de septiembre al 20 de enero");
  });

  it("un hito que vence después de la ventana sigue siendo bloque (cortado) y no rompe", async () => {
    const g = await montar([
      proy("Borde Dos", "bd", [{ file: "ROADMAP.md", texto: rm("Borde Dos", "## H5 — Lejano [límite 2027-08-01]\n- [ ] a\n") }]),
    ]);
    expect(botones(g)).toHaveLength(1);
    expect(botones(g)[0]!.getAttribute("aria-label")).toContain("vence el 1 de agosto");
  });

  it("dos hitos con la misma fecha: el segundo empieza 7 días antes (fecha − 7)", async () => {
    const g = await montar([
      proy("Borde Tres", "bt", [
        { file: "ROADMAP.md", texto: rm("Borde Tres", "## H0 — A [límite 2027-01-10]\n- [ ] a\n\n## H1 — B [límite 2027-01-10]\n- [ ] b\n") },
      ]),
    ]);
    const bs = botones(g);
    expect(bs).toHaveLength(2);
    expect(bs[1]!.getAttribute("aria-label")).toContain("Va del 3 de enero al 10 de enero");
  });
});

describe("A2 proyectos sin hitos o sin fechas", () => {
  it("sin ningún hito: la franja aparece y no hay bloques ni errores", async () => {
    const g = await montar([proy("Vacío Total", "vt", [{ file: "ROADMAP.md", texto: rm("Vacío Total", "") }])]);
    expect(norm(g.textContent)).toContain("Vacío Total");
    expect(botones(g)).toHaveLength(0);
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });

  it("ningún hito con fecha: «Sin fechas límite» y ningún bloque", async () => {
    const g = await montar([
      proy("Sin Fechas", "sf", [{ file: "ROADMAP.md", texto: rm("Sin Fechas", "## H0 — Idea\n- [ ] a\n\n## H1 — Otra\n- [ ] b\n") }]),
    ]);
    expect(norm(g.textContent)).toContain("Sin fechas límite");
    expect(botones(g)).toHaveLength(0);
  });
});

describe("A3 escala y teclado", () => {
  it("12 proyectos: 12 franjas; → recorre todos los bloques en orden y se detiene en el último", async () => {
    const ps = Array.from({ length: 12 }, (_, i) =>
      proy(`Proy ${String.fromCharCode(65 + i)}`, `mp${i}`, [
        { file: "ROADMAP.md", texto: rm(`Proy ${String.fromCharCode(65 + i)}`, "## H0 — Único [límite 2027-02-01]\n- [ ] a\n") },
      ]),
    );
    const g = await montar(ps);
    const lista = within(g).getByRole("list", { name: /^Proyectos en la línea de tiempo/ });
    expect([...lista.children].filter((e) => e.getAttribute("role") === "listitem" || e.tagName === "LI")).toHaveLength(12);
    const bs = botones(g);
    expect(bs).toHaveLength(12);
    const u = userEvent.setup();
    bs[0]!.focus();
    for (let i = 0; i < 15; i++) await u.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(bs[11]);
    for (let i = 0; i < 15; i++) await u.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(bs[0]);
  });

  it("4 pistas en un proyecto: una etiqueta «pista ‹nombre›» por fila", async () => {
    const pistas = ["Uno", "Dos", "Tres", "Cuatro"].map((n) => ({
      file: `${n.toLowerCase()}/ROADMAP.md`,
      texto: `---\nproyecto: Multi\npista: ${n}\n---\n\n# ROADMAP — Multi\n\n## H0 — Meta [límite 2027-02-01]\n- [ ] a\n`,
    }));
    const g = await montar([proy("Multi", "mu", pistas)]);
    const t = norm(g.textContent);
    for (const n of ["Uno", "Dos", "Tres", "Cuatro"]) expect(t).toContain(`pista ${n}`);
    expect(botones(g)).toHaveLength(4);
  });

  it("Esc con el panel cerrado no cambia el foco ni lanza errores", async () => {
    const g = await montar([
      proy("Esc Solo", "es", [{ file: "ROADMAP.md", texto: rm("Esc Solo", "## H0 — A [límite 2027-02-01]\n- [ ] a\n") }]),
    ]);
    const b = botones(g)[0]!;
    b.focus();
    await userEvent.setup().keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(b));
    expect(b.getAttribute("aria-expanded")).toBe("false");
  });
});
