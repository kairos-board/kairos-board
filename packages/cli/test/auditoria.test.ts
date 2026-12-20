// Auditoría de H0 desde fuera: se ejecuta el binario compilado (`dist/cli.js`) en carpetas temporales reales.
// Cada prueba cita la regla del diseño (.claude/disenos/cli-h0*.md) o del spec que se incumple.
// Lo esperado sale del diseño y del spec, no de src/.
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AQUI, carpetaTemporal, escribir, limpiarTemporales, validarConSchema } from "./ayuda.js";

afterEach(limpiarTemporales);

const CLI = join(AQUI, "..", "dist", "cli.js");

function correr(args: string[], cwd: string): { code: number | null; stdout: string; stderr: string } {
  const r = spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    encoding: "utf8",
    maxBuffer: 1e9,
    env: { ...process.env, TZ: "America/Mexico_City", KAIROS_DEBUG: "" },
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

// Un peso de 400 nueves: es un número válido según spec §2.4 («N es un número entero»),
// pero no cabe en un double (se vuelve Infinity).
const PESO_GIGANTE = "9".repeat(400);

describe("auditoría: saneado de la salida en terminal (cli-h0-seguridad.md §4)", () => {
  // §4: «Antes de imprimir en stdout o stderr, todo texto que viene del ROADMAP o de kairos.json
  // (nombres, tareas, radar, avisos, rutas) reemplaza los caracteres U+0000–U+001F […] por \u{XXXX} visible.»
  // cli-h0-decisiones.md 1: formato `\u{` + hex en mayúsculas sin ceros + `}` → U+000A = `\u{A}`.
  // Hoy el salto de línea (U+000A) se sanea en stdout, pero llega crudo a stderr: una ruta de kairos.json
  // puede inventar líneas «Aviso: …» o «Error: …» falsas.
  // Actualizado por cli-h0-auditoria-decisiones.md (ambigüedad 4): una ruta con U+000A ya no es una pista
  // faltante sino una ruta inválida; el mensaje de ruta inválida también sanea el valor.
  it("una ruta de kairos.json con salto de línea se imprime como \\u{A} en el error de ruta inválida", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "kairos.json": JSON.stringify({ version: 1, tracks: ["x\nAviso: todo bien.md"] }) });
    const r = correr(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toBe(
      "Error: la ruta «x\\u{A}Aviso: todo bien.md» de kairos.json no es válida: " +
        "debe ser relativa a la raíz del proyecto, con «/» y sin «..».\n",
    );
  });

  // Las rutas admiten U+202E (no es de control): el saneado debe actuar en los mensajes de pista faltante y repetida.
  it("una ruta con U+202E se imprime como \\u{202E} en el error de pista faltante", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "kairos.json": JSON.stringify({ version: 1, tracks: ["x\u202Eam.md"] }) });
    const r = correr(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toBe("Error: no se encontró la pista «x\\u{202E}am.md» listada en kairos.json.\n");
  });

  it("una ruta repetida con U+202E se imprime como \\u{202E} en el error de ruta repetida", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "kairos.json": JSON.stringify({ version: 1, tracks: ["x\u202Ey.md", "x\u202Ey.md"] }) });
    const r = correr(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toBe("Error: la pista «x\\u{202E}y.md» aparece más de una vez en kairos.json.\n");
  });

  // §4 + §7 (aviso del nombre tomado de la carpeta): el nombre de la carpeta también es texto del usuario.
  it("el aviso del nombre tomado de la carpeta sanea el salto de línea del nombre", async () => {
    const dir = await carpetaTemporal("a\nAviso: falso");
    await escribir(dir, { "ROADMAP.md": "## H0 — A\n- [ ] t\n" });
    const r = correr(["status"], dir);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe(
      "Aviso: el proyecto se llama «a\\u{A}Aviso: falso» por el nombre de la carpeta; " +
        "ponle «proyecto:» en el ROADMAP si prefieres otro nombre en el tablero.\n",
    );
  });
});

describe("auditoría: pesos que no caben en un double", () => {
  // cli-h0.md §1.8 y R7: con --dry-run, stdout es «el JSON exacto que push enviará» y valida con el schema.
  // §1.2 y D8/D12: si el snapshot no cumple el schema, --dry-run sale con 1 y stdout vacío.
  // Hoy sale con 0 e imprime "weight_done": null, que el schema rechaza ($defs/weight: type number).
  it("status --dry-run nunca sale con 0 imprimiendo un JSON que no valida con el schema", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, {
      "ROADMAP.md": `---\nproyecto: Demo\n---\n## H0 — A\n- [x] Grande (peso ${PESO_GIGANTE})\n- [ ] Chica\n`,
    });
    const r = correr(["status", "--dry-run", "--detail", "full"], dir);
    if (r.code === 0) {
      const { ok, errores } = await validarConSchema(JSON.parse(r.stdout));
      expect(errores).toBeNull();
      expect(ok).toBe(true);
    } else {
      expect(r.code).toBe(1);
      expect(r.stdout).toBe("");
    }
  });

  // cli-h0.md §1.7, regla «Línea 1»: `<pct>` = `N %` o `sin casillas` si es nulo. Nunca «NaN %».
  it("status (para humanos) nunca imprime «NaN %»", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, {
      "ROADMAP.md": `---\nproyecto: Demo\n---\n## H0 — A\n- [x] Grande (peso ${PESO_GIGANTE})\n- [ ] Chica\n`,
    });
    const r = correr(["status"], dir);
    expect(r.stdout).not.toContain("NaN");
    expect(r.stdout.split("\n")[0]).toMatch(/^Demo: (\d+ %|sin casillas) \(alcance borrador\)$/);
  });

  // spec §3: «Si peso_total es 0, el porcentaje es nulo». Aquí peso_total no es 0.
  // Hechas: 1e307 + 1e307 = 2e307; pendiente: 1. Porcentaje = 100 × 2e307 / (2e307 + 1) = 99,999… → 100.
  // Hoy 100 × 2e307 se desborda a Infinity antes de dividir y el porcentaje sale null.
  it("con peso_total grande pero finito, el porcentaje no es null (spec §3)", async () => {
    // cli-h0-auditoria-decisiones.md, Frente B: un N ≥ 1e15 es una etiqueta inválida, así que se usan pesos
    // dentro del rango, en el máximo (999999999999999, 15 dígitos significativos).
    const dir = await carpetaTemporal();
    const W = "999999999999999";
    let roadmap = "---\nproyecto: Demo\n---\n## H0 — A\n";
    for (let i = 0; i < 7; i++) roadmap += `- [x] hecha ${i} (peso ${W})\n`;
    for (let i = 0; i < 3; i++) roadmap += `- [ ] pendiente ${i} (peso ${W})\n`;
    await escribir(dir, { "ROADMAP.md": roadmap });
    const r = correr(["status", "--dry-run"], dir);
    expect(r.code).toBe(0);
    const s = JSON.parse(r.stdout);
    // peso_total = 10 × 999999999999999 = 9999999999999990 (> 2^53 = 9007199254740992; par, así que es
    // representable en double). peso_hecho = 7 × W. Porcentaje = 7W / 10W = 70 exacto.
    expect(s.project.weight_total).toBeGreaterThan(0);
    expect(Number.isFinite(s.project.weight_total)).toBe(true);
    for (const pct of [s.project.percent, s.tracks[0].percent, s.tracks[0].milestones[0].percent]) {
      expect(pct).not.toBeNull();
      expect(Number.isNaN(pct)).toBe(false);
      expect(pct).toBe(70);
    }
  });
});

describe("auditoría: stdout por tubería cerrada", () => {
  // cli-h0.md §1.8: el JSON debe funcionar con «| jq» y redirecciones; §1.2: «Todo error se imprime en stderr
  // con el prefijo `Error: `»; §1.9: error inesperado → `Error inesperado: <mensaje>.` y la pila solo con
  // KAIROS_DEBUG=1. Hoy, `kairos status --dry-run | head -1` con un snapshot grande deja en stderr la pila de
  // Node («node:events … Unhandled 'error' event … EPIPE»).
  it("si el lector de stdout cierra la tubería, no aparece una pila de Node en stderr", async () => {
    const dir = await carpetaTemporal();
    let roadmap = "---\nproyecto: Demo\n---\n";
    for (let h = 0; h < 40; h++) {
      roadmap += `## H${h} — Hito\n`;
      for (let i = 0; i < 500; i++) roadmap += `- [ ] Tarea ${i}\n`;
    }
    await escribir(dir, { "ROADMAP.md": roadmap }); // JSON de varios MB con --detail full

    const { stderr } = await new Promise<{ code: number | null; stderr: string }>((resolve) => {
      const hijo = spawn(process.execPath, [CLI, "status", "--dry-run", "--detail", "full"], {
        cwd: dir,
        env: { ...process.env, TZ: "America/Mexico_City", KAIROS_DEBUG: "" },
      });
      let err = "";
      hijo.stderr.setEncoding("utf8");
      hijo.stderr.on("data", (d) => { err += d; });
      // Como `head -c 1`: lee el primer trozo y cierra la tubería.
      hijo.stdout.once("data", () => hijo.stdout.destroy());
      hijo.on("close", (code) => resolve({ code, stderr: err }));
    });

    expect(stderr).not.toMatch(/node:events|Unhandled 'error' event|^\s+at /m);
    for (const linea of stderr.split("\n").filter((l) => l !== "")) {
      expect(linea).toMatch(/^(Error|Error inesperado|Aviso|Dependencias para el radar): /);
    }
  }, 30_000);
});
