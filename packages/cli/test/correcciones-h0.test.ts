// Frente A: correcciones del CLI de H0 antes de su primer commit.
// Fuentes (mandan sobre cli-h0.md, cli-h0-seguridad.md y cli-h0-decisiones.md):
// - .claude/disenos/cli-h0-seguridad-impl.md: B1, B3, B5 (A1 y B2 están en git.test.ts).
// - .claude/disenos/cli-h0-revision.md: R2, R4 (R3 está en git.test.ts).
// - .claude/disenos/cli-h0-auditoria-decisiones.md, «Frente A»: EPIPE, pistas iguales tras realpath,
//   rutas y nombres con caracteres de control, opciones repetidas, `--opción=valor` y «no lleva valor».
// Lo esperado sale de esos diseños, no de src/.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, openSync, readdirSync, readFileSync, statSync } from "node:fs";
import { realpath, symlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseCommand, UsageError } from "../src/args.js";
import { normalizeTrackPath } from "../src/config.js";
import { validateProjectName } from "../src/template.js";
import {
  AQUI,
  LINEA_AYUDA,
  RAIZ_REPO,
  carpetaTemporal,
  ejecutar,
  escribir,
  existe,
  limpiarTemporales,
  lineas,
  listar,
} from "./ayuda.js";

afterEach(limpiarTemporales);

const CLI = join(AQUI, "..", "dist", "cli.js");
const SIMPLE = "---\nproyecto: Demo\n---\n## H0 — Base\n- [x] Hecha\n- [ ] Pendiente\n";

function correr(
  args: string[],
  cwd: string,
  extra: { stdio?: any; env?: Record<string, string> } = {},
): { code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string } {
  expect(existsSync(CLI), `falta ${CLI}: corre «pnpm build» antes de las pruebas`).toBe(true);
  const r = spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    encoding: "utf8",
    timeout: 10_000,
    stdio: extra.stdio,
    env: { ...process.env, TZ: "America/Mexico_City", KAIROS_DEBUG: "", ...extra.env },
  });
  return { code: r.status, signal: r.signal, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function errorDeUso(argv: string[]): UsageError {
  let error: unknown = null;
  try {
    parseCommand(argv);
  } catch (e) {
    error = e;
  }
  expect(error, `parseCommand(${JSON.stringify(argv)}) debía lanzar UsageError`).toBeInstanceOf(UsageError);
  return error as UsageError;
}

/** Ninguna línea de stderr puede empezar con el texto inyectado. */
function sinLineaInyectada(stderr: string, inyectado: string): void {
  for (const l of stderr.split("\n")) expect(l.startsWith(inyectado), `línea inyectada en stderr: ${JSON.stringify(l)}`).toBe(false);
}

/** ¿El sistema de archivos de las carpetas temporales distingue mayúsculas? (APFS por defecto no). */
async function sinDistinguirMayusculas(): Promise<boolean> {
  const dir = await carpetaTemporal("sonda");
  await escribir(dir, { "SONDA.md": "x" });
  return existe(join(dir, "sonda.md"));
}

// ---------------------------------------------------------------------------------------------

describe("R2: sin caracteres invisibles crudos en el código (revisión R2, «Trojan Source»)", () => {
  // U+202A–U+202E, U+2066–U+2069 y U+FEFF deben escribirse como escapes `\u202A`, nunca crudos.
  // El diseño exige packages/*/src; también se revisan las pruebas, porque R2 dice «cualquier otro archivo de src o test».
  const prohibidos = /[\u202A-\u202E\u2066-\u2069\uFEFF]/u;

  function archivos(dir: string): string[] {
    if (!existsSync(dir)) return [];
    const out: string[] = [];
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre);
      if (statSync(ruta).isDirectory()) out.push(...archivos(ruta));
      else if (/\.(ts|tsx|js|mjs|cjs)$/.test(nombre)) out.push(ruta);
    }
    return out;
  }

  const paquetes = readdirSync(join(RAIZ_REPO, "packages"));

  // packages/roadmap/test es de otro frente: aquí solo se revisan todos los src y las pruebas del CLI.
  it.each([
    ...paquetes.map((p) => `packages/${p}/src`),
    "packages/cli/test",
  ])("ningún archivo de %s contiene esos caracteres crudos", (rel) => {
    const culpables: string[] = [];
    {
      for (const f of archivos(join(RAIZ_REPO, rel))) {
        const ls = readFileSync(f, "utf8").split("\n");
        ls.forEach((l, i) => {
          if (prohibidos.test(l)) culpables.push(`${f.slice(RAIZ_REPO.length + 1)}:${i + 1}`);
        });
      }
    }
    expect(culpables).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------

describe("B1: ningún valor del usuario inventa líneas en stderr (seguridad-impl B1, auditoría fallo 1)", () => {
  it("clave desconocida «zz\\nAviso: falso» → el aviso la muestra con \\u{A} y no aparece una línea «Aviso: falso»", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "kairos.json": JSON.stringify({ version: 1, "zz\nAviso: falso": 1 }), "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(0);
    sinLineaInyectada(r.stderr, "Aviso: falso");
    expect(r.stderr).toContain("Aviso: clave desconocida en kairos.json: «zz\\u{A}Aviso: falso». Se ignora.\n");
  });

  it("nombre de carpeta con salto de línea en el bloque de pistas con distinto proyecto", async () => {
    const dir = await carpetaTemporal("api\nAviso: falso");
    await escribir(dir, {
      "kairos.json": JSON.stringify({ version: 1, tracks: ["ROADMAP.md", "otra/ROADMAP.md"] }),
      "ROADMAP.md": SIMPLE,
      "otra/ROADMAP.md": "## H0 — Base\n- [ ] t\n", // sin «proyecto:» → nombre de la carpeta
    });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    sinLineaInyectada(r.stderr, "Aviso: falso");
    expect(r.stderr).toContain("  otra/ROADMAP.md → «api\\u{A}Aviso: falso» (nombre de la carpeta; falta «proyecto:»)\n");
  });

  it("init --track con salto de línea → ninguna línea de stderr empieza por el texto inyectado", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(["init", "--track", "x\nAviso: todo bien.md"], dir);
    expect(r.code).not.toBe(0);
    sinLineaInyectada(r.stderr, "Aviso: todo bien");
    expect(await listar(dir)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------

describe("B3: HOME que pasa por un symlink (seguridad-impl B3, revisión R1)", () => {
  // La búsqueda empieza en realpath(start) y compara contra realpath(homedir()), así que el kairos.json de HOME
  // nunca se usa, aunque HOME y la carpeta actual lleguen por caminos distintos al mismo lugar.
  async function preparar(): Promise<{ real: string; enlace: string }> {
    const real = await carpetaTemporal("home-real");
    await escribir(real, { "kairos.json": '{"version":1,"tracks":["no-existe.md"]}', "sub/ROADMAP.md": SIMPLE });
    const enlace = join(dirname(real), "home-enlace");
    await symlink(real, enlace);
    return { real: await realpath(real), enlace };
  }

  async function statusCon(home: string, cwd: string) {
    const antes = process.env.HOME;
    process.env.HOME = home;
    try {
      return await ejecutar(["status", "--dry-run"], cwd, { env: { ...process.env, HOME: home } });
    } finally {
      process.env.HOME = antes;
    }
  }

  it("HOME = enlace y carpeta actual = ruta real/sub → no usa el kairos.json de HOME", async () => {
    const { real, enlace } = await preparar();
    const r = await statusCon(enlace, join(real, "sub"));
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).tracks[0].file).toBe("ROADMAP.md");
  });

  it("HOME = ruta real y carpeta actual = enlace/sub → tampoco", async () => {
    const { real, enlace } = await preparar();
    const r = await statusCon(real, join(enlace, "sub"));
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).tracks[0].file).toBe("ROADMAP.md");
  });
});

// ---------------------------------------------------------------------------------------------

describe("B5: un kairos.json mal formado no repite su contenido (seguridad-impl B5, revisión R4)", () => {
  // Mensaje: `kairos.json no es JSON válido (línea L, columna C).` Línea y columna empiezan en 1.
  it("{\"version\":1,\"token\":ghp_SECRETO123} → solo línea y columna, sin el secreto", async () => {
    const dir = await carpetaTemporal();
    // `{"version":1,"token":` mide 21 caracteres; la «g» inesperada está en la columna 22.
    await escribir(dir, { "kairos.json": '{"version":1,"token":ghp_SECRETO123}', "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).not.toContain("ghp_SECRETO");
    expect(r.stderr).not.toContain("SECRETO");
    expect(r.stderr).toContain("línea 1");
    expect(r.stderr).toBe("Error: kairos.json no es JSON válido (línea 1, columna 22).\n");
  });

  it("error en la tercera línea → línea 3 y la columna dentro de esa línea", async () => {
    const dir = await carpetaTemporal();
    // Línea 3: `  "tracks": [ghp_X]`; `  "tracks": [` mide 13 caracteres → la «g» está en la columna 14.
    await escribir(dir, { "kairos.json": '{\n  "version": 1,\n  "tracks": [ghp_X]\n}\n', "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).not.toContain("ghp_X");
    expect(r.stderr).toBe("Error: kairos.json no es JSON válido (línea 3, columna 14).\n");
  });
});

// ---------------------------------------------------------------------------------------------

describe("R4: kairos.json se lee con la misma rutina segura que las pistas (revisión R4)", () => {
  it("kairos.json -> ../fuera.json → salida 1, «apunta fuera del proyecto», stdout vacío", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "../fuera.json": '{"version":1,"tracks":["ROADMAP.md"]}', "ROADMAP.md": SIMPLE });
    await symlink("../fuera.json", join(dir, "kairos.json"));
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toMatch(/^Error: «?kairos\.json»? apunta fuera del proyecto/m);
  });

  it("kairos.json -> config/kairos.json (dentro de la raíz) → válido", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "config/kairos.json": '{"version":1,"tracks":["plan.md"]}', "plan.md": SIMPLE });
    await symlink("config/kairos.json", join(dir, "kairos.json"));
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).tracks[0].file).toBe("plan.md");
  });

  it("kairos.json es un FIFO → salida 1 sin colgarse, y el mensaje nombra kairos.json", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": SIMPLE });
    execFileSync("mkfifo", [join(dir, "kairos.json")]);
    const r = correr(["status"], dir);
    expect(r.signal, "el CLI se colgó abriendo el FIFO").toBeNull();
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toMatch(/^Error: «?kairos\.json»? no es un archivo\.$/m);
  }, 20_000);

  it("kairos.json de más de 1 MiB → salida 1 con «pesa más de 1 MiB»", async () => {
    const dir = await carpetaTemporal();
    // JSON válido de 1 048 577 bytes: un objeto con un relleno en una clave desconocida.
    const base = '{"version":1,"relleno":""}';
    const relleno = "a".repeat(1024 * 1024 + 1 - base.length);
    await escribir(dir, { "kairos.json": `{"version":1,"relleno":"${relleno}"}`, "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toMatch(/^Error: «?kairos\.json»? pesa más de 1 MiB\.$/m);
  });
});

// ---------------------------------------------------------------------------------------------

describe("EPIPE y errores de escritura (auditoría, fallo 4)", () => {
  it("el receptor cierra la tubería (| head) → salida 0 y stderr vacío", async () => {
    const dir = await carpetaTemporal();
    let roadmap = "---\nproyecto: Demo\n---\n";
    for (let h = 0; h < 40; h++) {
      roadmap += `## H${h} — Hito\n`;
      for (let i = 0; i < 500; i++) roadmap += `- [ ] Tarea ${i}\n`;
    }
    await escribir(dir, { "ROADMAP.md": roadmap });
    expect(existsSync(CLI), `falta ${CLI}`).toBe(true);

    const { code, stderr } = await new Promise<{ code: number | null; stderr: string }>((resolve) => {
      const hijo = spawn(process.execPath, [CLI, "status", "--dry-run", "--detail", "full"], {
        cwd: dir,
        env: { ...process.env, TZ: "America/Mexico_City", KAIROS_DEBUG: "" },
      });
      let err = "";
      hijo.stderr.setEncoding("utf8");
      hijo.stderr.on("data", (d) => { err += d; });
      hijo.stdout.once("data", () => hijo.stdout.destroy());
      hijo.on("close", (c) => resolve({ code: c, stderr: err }));
    });
    // La línea informativa del radar (H2 §1.5, C7) puede salir con --dry-run; nada más.
    expect(stderr.split("\n").filter((l) => l !== "" && !l.startsWith("Dependencias para el radar: "))).toEqual([]);
    expect(code).toBe(0);
  }, 30_000);

  it("otro error de escritura (stdout abierto solo para lectura) → «Error: no se pudo escribir la salida.» y salida 1", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": SIMPLE, "../solo-lectura.txt": "" });
    const fd = openSync(join(dirname(dir), "solo-lectura.txt"), "r"); // escribir aquí da EBADF, no EPIPE
    try {
      const r = correr(["status"], dir, { stdio: ["ignore", fd, "pipe"] });
      expect(r.signal).toBeNull();
      expect(r.stderr).toBe("Error: no se pudo escribir la salida.\n");
      expect(r.code).toBe(1);
    } finally {
      closeSync(fd);
    }
  });
});

// ---------------------------------------------------------------------------------------------

describe("pistas que, tras realpath, son el mismo archivo (auditoría, ambigüedad 1)", () => {
  it("status: «ROADMAP.md» y un symlink «alias.md» a él → salida 1 con el mensaje exacto", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": SIMPLE, "kairos.json": '{"version":1,"tracks":["ROADMAP.md","alias.md"]}' });
    await symlink("ROADMAP.md", join(dir, "alias.md"));
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toBe("Error: «ROADMAP.md» y «alias.md» son el mismo archivo.\n");
  });

  it("status: una carpeta intermedia que es un enlace (plan -> docs) también cuenta", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, {
      "docs/ROADMAP.md": SIMPLE,
      "kairos.json": '{"version":1,"tracks":["docs/ROADMAP.md","plan/ROADMAP.md"]}',
    });
    await symlink("docs", join(dir, "plan"));
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toBe("Error: «docs/ROADMAP.md» y «plan/ROADMAP.md» son el mismo archivo.\n");
  });

  it("status: «roadmap.md» y «ROADMAP.md» en un sistema que no distingue mayúsculas → salida 1", async (ctx) => {
    if (!(await sinDistinguirMayusculas())) ctx.skip();
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": SIMPLE, "kairos.json": '{"version":1,"tracks":["roadmap.md","ROADMAP.md"]}' });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toBe("Error: «roadmap.md» y «ROADMAP.md» son el mismo archivo.\n");
  });

  it("el campo file usa la ruta tal como está en kairos.json (symlink)", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "docs/plan.md": SIMPLE, "kairos.json": '{"version":1,"tracks":["alias.md"]}' });
    await symlink("docs/plan.md", join(dir, "alias.md"));
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).tracks[0].file).toBe("alias.md");
  });

  it("el campo file usa la ruta tal como está en kairos.json (mayúsculas distintas del disco)", async (ctx) => {
    if (!(await sinDistinguirMayusculas())) ctx.skip();
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": SIMPLE, "kairos.json": '{"version":1,"tracks":["Roadmap.md"]}' });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).tracks[0].file).toBe("Roadmap.md");
  });

  it("init --track ROADMAP.md --track alias.md (symlink) → salida 2, mensaje exacto y nada creado", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": SIMPLE });
    await symlink("ROADMAP.md", join(dir, "alias.md"));
    const r = await ejecutar(["init", "--track", "ROADMAP.md", "--track", "alias.md"], dir);
    expect(r.code).toBe(2);
    expect(lineas(r.stderr)[0]).toBe("Error: «ROADMAP.md» y «alias.md» son el mismo archivo.");
    expect(r.stdout).toBe("");
    expect(await existe(join(dir, "kairos.json"))).toBe(false);
  });

  it("init --track roadmap.md --track ROADMAP.md sin distinguir mayúsculas → salida 2, nada creado", async (ctx) => {
    if (!(await sinDistinguirMayusculas())) ctx.skip();
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["init", "--track", "roadmap.md", "--track", "ROADMAP.md"], dir);
    expect(r.code).toBe(2);
    expect(lineas(r.stderr)[0]).toBe("Error: «roadmap.md» y «ROADMAP.md» son el mismo archivo.");
    expect(await existe(join(dir, "kairos.json"))).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------

describe("rutas con caracteres de control (auditoría, ambigüedad 4)", () => {
  // Se rechazan U+0000–U+001F y U+007F–U+009F en normalizeTrackPath, como cualquier ruta inválida.
  it.each([
    ["U+0000", "a\u0000.md"],
    ["U+0001", "a\u0001.md"],
    ["tabulación U+0009", "a\tb.md"],
    ["salto de línea U+000A", "x\nAviso: falso.md"],
    ["retorno de carro U+000D", "a\r.md"],
    ["escape U+001B", "a\u001b[31m.md"],
    ["U+001F", "a\u001f.md"],
    ["DEL U+007F", "a\u007f.md"],
    ["U+0080", "a\u0080.md"],
    ["NEL U+0085", "a\u0085.md"],
    ["U+009F", "a\u009f.md"],
    ["en una carpeta", "do\u0007cs/ROADMAP.md"],
  ])("%s → null", (_n, entrada) => {
    expect(normalizeTrackPath(entrada)).toBeNull();
  });

  it.each([
    ["espacio duro U+00A0 (fuera del rango)", "a b.md"],
    ["espacio normal", "mi plan.md"],
    ["acentos y ñ", "años/ñandú.md"],
  ])("%s → válida", (_n, entrada) => {
    expect(normalizeTrackPath(entrada)).toBe(entrada);
  });

  it("status con una pista «a\\u0007.md» en kairos.json → error de ruta inválida (salida 1), con el carácter saneado", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "kairos.json": JSON.stringify({ version: 1, tracks: ["a\u0007.md"] }) });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toBe(
      "Error: la ruta «a\\u{7}.md» de kairos.json no es válida: debe ser relativa a la raíz del proyecto, con «/» y sin «..».\n",
    );
  });

  it("init --track con un carácter de control → salida 2 (valor de opción) y nada creado", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(["init", "--track", "a\u0001.md"], dir);
    expect(r.code).toBe(2);
    expect(r.stderr).not.toContain("\u0001");
    expect(await listar(dir)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------

describe("opciones: repetidas, antes del comando, --opción=valor y «no lleva valor» (auditoría, ambigüedad 5)", () => {
  it("si una opción se repite, vale la última (--detail, --today, --project)", () => {
    expect(parseCommand(["status", "--detail", "summary", "--detail", "full"])).toMatchObject({ detail: "full" });
    expect(parseCommand(["status", "--today", "2026-01-01", "--today", "2026-02-02"])).toMatchObject({ today: "2026-02-02" });
    expect(parseCommand(["init", "--project", "Primero", "--project", "Segundo"])).toMatchObject({ project: "Segundo" });
  });

  it("--track sigue siendo repetible: se acumulan en orden (no «vale la última»)", () => {
    expect(parseCommand(["init", "--track", "a.md", "--track", "b.md"])).toMatchObject({ tracks: ["a.md", "b.md"] });
  });

  it("las opciones pueden ir antes del comando", () => {
    expect(parseCommand(["--dry-run", "status"])).toEqual({ kind: "status", dryRun: true });
    expect(parseCommand(["--detail", "full", "status"])).toEqual({ kind: "status", dryRun: false, detail: "full" });
    expect(parseCommand(["--project", "Demo", "init"])).toEqual({ kind: "init", project: "Demo", tracks: [] });
  });

  it("--opción=valor funciona igual que «--opción valor»", () => {
    expect(parseCommand(["status", "--detail=full", "--today=2026-01-01"])).toEqual({
      kind: "status",
      dryRun: false,
      detail: "full",
      today: "2026-01-01",
    });
  });

  it("un valor que empieza por «-» se pasa con --opción=valor", () => {
    expect(parseCommand(["init", "--project=-raro"])).toMatchObject({ project: "-raro" });
    expect(parseCommand(["init", "--track=-plan.md"])).toMatchObject({ tracks: ["-plan.md"] });
  });

  it("opción que no lleva valor: --dry-run=true → «la opción «--dry-run» no lleva valor.»", () => {
    expect(errorDeUso(["status", "--dry-run=true"]).message).toContain("la opción «--dry-run» no lleva valor.");
    expect(errorDeUso(["status", "--dry-run="]).message).toContain("la opción «--dry-run» no lleva valor.");
  });

  it("kairos status --dry-run=sí → salida 2, mensaje exacto y la línea de ayuda", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(["status", "--dry-run=sí"], dir);
    expect(r.code).toBe(2);
    expect(r.stdout).toBe("");
    expect(lineas(r.stderr)).toEqual(["Error: la opción «--dry-run» no lleva valor.", LINEA_AYUDA]);
  });

  it("kairos status --detail=full --detail=summary → el JSON sale con detail summary", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status", "--dry-run", "--detail=full", "--detail=summary"], dir);
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).detail).toBe("summary");
  });
});

// ---------------------------------------------------------------------------------------------

describe("nombre del proyecto sin caracteres de control (auditoría, ambigüedad 6)", () => {
  it.each([
    ["U+0000", "a\u0000b"],
    ["U+0001", "a\u0001b"],
    ["tabulación en medio", "Mi\tproyecto"],
    ["escape U+001B", "Mi \u001b[31mproyecto"],
    ["U+001F", "a\u001fb"],
    ["DEL U+007F", "a\u007fb"],
    ["NEL U+0085", "a\u0085b"],
    ["U+009F", "a\u009fb"],
  ])("%s → inválido", (_n, nombre) => {
    expect(validateProjectName(nombre)).not.toBeNull();
  });

  it("espacio duro U+00A0 en medio es válido (fuera del rango)", () => {
    expect(validateProjectName("Mi proyecto")).toBeNull();
  });

  it("init --project con U+0007 → salida 2 (vino de --project), sin el carácter crudo en stderr, nada creado", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(["init", "--project", "Mi\u0007proyecto"], dir);
    expect(r.code).toBe(2);
    expect(r.stderr.startsWith("Error: ")).toBe(true);
    expect(r.stderr).not.toContain("\u0007");
    expect(await listar(dir)).toEqual([]);
  });

  it("init en una carpeta cuyo nombre lleva U+0001 → salida 1 (vino de la carpeta), nada creado", async () => {
    const dir = await carpetaTemporal("mi\u0001proyecto");
    const r = await ejecutar(["init"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr.startsWith("Error: ")).toBe(true);
    expect(r.stderr).not.toContain("\u0001");
    expect(await listar(dir)).toEqual([]);
  });
});
