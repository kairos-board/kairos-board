// Revisión estática de .github/workflows/radar.yml (h2-diseno.md §1.7, §1.8 y «Revisión del workflow» de §4).
// Sin parser de YAML (el paquete no tiene dependencias): se razona sobre el texto, línea por línea.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RUTA = join(import.meta.dirname, "..", "..", "..", ".github", "workflows", "radar.yml");
const leer = () => readFileSync(RUTA, "utf8");
/** El texto sin comentarios, para que una advertencia en un comentario no dispare falsos positivos. */
const sinComentarios = () => leer().split(/\r?\n/).map((l) => l.replace(/(^|\s)#.*$/, "")).join("\n");

describe("radar.yml", () => {
  it("existe", () => {
    expect(existsSync(RUTA)).toBe(true);
  });

  it("corre los lunes a las 06:00 UTC y a mano (schedule + workflow_dispatch)", () => {
    const t = sinComentarios();
    expect(t).toMatch(/cron:\s*["']0 6 \* \* 1["']/);
    expect(t).toMatch(/^\s*workflow_dispatch:/m);
  });

  it("A2: sin pull_request, pull_request_target ni workflow_run", () => {
    const t = sinComentarios();
    for (const e of ["pull_request", "pull_request_target", "workflow_run", "issue_comment", "push:"]) {
      expect(t, e).not.toMatch(new RegExp(`^\\s*${e}`, "m"));
    }
  });

  it("A2: permissions vacío en el nivel del workflow", () => {
    const t = sinComentarios();
    expect(t).toMatch(/^permissions:\s*\{\s*\}\s*$/m);
  });

  it("A2: concurrency radar", () => {
    const t = sinComentarios();
    expect(t).toMatch(/^concurrency:\s*(radar\s*$|[\s\S]*?group:\s*radar\b)/m);
  });

  it("A2: el job con secretos usa el environment «radar» y tiene timeout-minutes 15", () => {
    const t = sinComentarios();
    expect(t).toMatch(/^\s*environment:\s*radar\s*$/m);
    expect(t).toMatch(/^\s*timeout-minutes:\s*15\s*$/m);
  });

  it("A2: todas las acciones (uses:) van fijadas por SHA de 40 hex", () => {
    const usos = [...sinComentarios().matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map((m) => m[1]!);
    for (const u of usos) {
      if (u.startsWith("./")) continue;
      expect(u, u).toMatch(/@[0-9a-f]{40}$/);
    }
  });

  it("A2: no instala dependencias (o, si lo hace, con --frozen-lockfile --ignore-scripts)", () => {
    const lineas = sinComentarios().split("\n").filter((l) => /(pnpm|npm|yarn)\s+(install|i|ci|add)\b/.test(l));
    for (const l of lineas) {
      expect(l, l).toMatch(/--ignore-scripts/);
      if (/pnpm/.test(l)) expect(l, l).toMatch(/--frozen-lockfile/);
    }
  });

  it("A2: el código del radar corre sin instalar (node --experimental-strip-types) o desde un artefacto compilado", () => {
    const t = sinComentarios();
    expect(t).toMatch(/--experimental-strip-types|actions\/download-artifact@/);
  });

  it("los secretos se leen solo con ${{ secrets.RADAR_SECRET }} y ${{ secrets.ANTHROPIC_API_KEY }}; ningún otro secreto", () => {
    const nombres = [...sinComentarios().matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((m) => m[1]!);
    for (const n of nombres) expect(["RADAR_SECRET", "ANTHROPIC_API_KEY", "GITHUB_TOKEN"], n).toContain(n);
  });

  it("los pasos de CVE no reciben ANTHROPIC_API_KEY (cve.ts no usa Claude)", () => {
    // Si el workflow define un paso/job de CVE, la key de Claude no debe estar en su bloque de env.
    const t = sinComentarios();
    const bloques = t.split(/^\s*-\s+name:/m);
    for (const b of bloques) {
      if (/radar[\s\S]*cve|packages\/radar\/src\/cve|run-cve/i.test(b) && !/news|claude|anthropic/i.test(b.split("\n")[0] ?? "")) {
        expect(b).not.toMatch(/ANTHROPIC_API_KEY/);
      }
    }
  });

  it("no interpola entradas del evento dentro de comandos run (inyección de comandos)", () => {
    const t = sinComentarios();
    expect(t).not.toMatch(/\$\{\{\s*github\.(head_ref|event\.(pull_request|issue|comment|head_commit))/);
    expect(t).not.toMatch(/\$\{\{\s*(inputs|github\.event\.inputs)\./);
  });

  it("no imprime el secreto: sin set -x, sin echo de secrets ni env de volcado", () => {
    const t = sinComentarios();
    expect(t).not.toMatch(/set\s+-[a-z]*x/);
    expect(t).not.toMatch(/echo[^\n]*\$\{\{\s*secrets\./);
    expect(t).not.toMatch(/^\s*(env|printenv)\s*$/m);
  });
});
