// Integración de `kairos status` en carpetas temporales reales (diseño cli-h0 §1.3, §1.7–§1.9, casos R1–R17 de §5.7;
// cli-h0-seguridad.md §1, §3, §4, §6 y §7: R18–R22 y aviso del nombre tomado de la carpeta).
import { execFileSync } from "node:child_process";
import { mkdir, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  EJEMPLO_ROADMAP,
  GENERADO_ESPERADO,
  SHA40,
  blobSha,
  carpetaTemporal,
  ejecutar,
  escribir,
  gitFalso,
  leerEjemplo,
  limpiarTemporales,
  lineas,
  validarConSchema,
} from "./ayuda.js";

afterEach(limpiarTemporales);

const SIMPLE = "---\nproyecto: Demo\n---\n## H0 — Base\n- [x] Hecha\n- [ ] Pendiente\n";

async function proyecto(archivos: Record<string, string>, nombre = "mi-proyecto"): Promise<string> {
  const dir = await carpetaTemporal(nombre);
  await escribir(dir, archivos);
  return dir;
}

describe("kairos status: raíz, configuración y pistas", () => {
  it("R1: sin kairos.json ni ROADMAP.md → salida 1", async () => {
    const dir = await proyecto({});
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toBe(
      "Error: no se encontró ROADMAP.md en esta carpeta. Créalo con «kairos init» o lista tus pistas en kairos.json.\n",
    );
  });

  it("R2: sin kairos.json y con ROADMAP.md → salida 0, detail summary", async () => {
    const dir = await proyecto({ "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(0);
    const s = JSON.parse(r.stdout);
    expect(s.detail).toBe("summary");
    expect(s.tracks.map((t: any) => t.file)).toEqual(["ROADMAP.md"]);
    expect(s.project.name).toBe("Demo");
  });

  it("R3: kairos.json con dos pistas faltantes y una presente → salida 1, una línea por pista faltante", async () => {
    const dir = await proyecto({
      "kairos.json": JSON.stringify({ version: 1, tracks: ["ROADMAP.md", "falta.md", "docs/ROADMAP.md"] }),
      "ROADMAP.md": SIMPLE,
    });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    const ls = lineas(r.stderr);
    expect(ls).toContain("Error: no se encontró la pista «falta.md» listada en kairos.json.");
    expect(ls).toContain("Error: no se encontró la pista «docs/ROADMAP.md» listada en kairos.json.");
  });

  it("R4: una pista que es una carpeta → salida 1, «no es un archivo»", async () => {
    const dir = await proyecto({ "kairos.json": '{"version":1,"tracks":["docs"]}', "docs/x.md": "" });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("Error: «docs» no es un archivo.\n");
  });

  it("R5: desde raíz/src/lib con kairos.json en la raíz → igual que desde la raíz, file relativo a la raíz", async () => {
    const dir = await proyecto({
      "kairos.json": '{"version":1,"tracks":["docs/ROADMAP.md"]}',
      "docs/ROADMAP.md": SIMPLE,
      "src/lib/.keep": "",
    });
    const desdeRaiz = await ejecutar(["status", "--dry-run"], dir);
    const desdeSub = await ejecutar(["status", "--dry-run"], join(dir, "src", "lib"));
    expect(desdeRaiz.code).toBe(0);
    expect(desdeSub).toEqual(desdeRaiz);
    expect(JSON.parse(desdeSub.stdout).tracks[0].file).toBe("docs/ROADMAP.md");
  });

  it("R6: kairos.json por encima de una carpeta con .git → no se usa; la raíz es la carpeta actual", async () => {
    const fuera = await proyecto({ "kairos.json": '{"version":1,"tracks":["no-existe.md"]}' }, "fuera");
    const repo = join(fuera, "repo");
    await escribir(repo, { "ROADMAP.md": "## H0 — x\n- [ ] t\n" });
    await mkdir(join(repo, ".git"));
    const r = await ejecutar(["status", "--dry-run"], repo);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).project.name).toBe("repo");
  });

  it("la carpeta con .git sí se revisa: kairos.json junto a .git se encuentra desde una subcarpeta", async () => {
    const dir = await proyecto({
      "kairos.json": '{"version":1,"tracks":["plan/ROADMAP.md"]}',
      "plan/ROADMAP.md": SIMPLE,
      ".git/HEAD": "",
    });
    await mkdir(join(dir, "src"));
    const r = await ejecutar(["status", "--dry-run"], join(dir, "src"));
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).tracks[0].file).toBe("plan/ROADMAP.md");
  });

  it(".git como archivo (worktree o submódulo) también detiene la búsqueda", async () => {
    const fuera = await proyecto({ "kairos.json": '{"version":1,"tracks":["no-existe.md"]}' }, "fuera");
    const sub = join(fuera, "sub");
    await escribir(sub, { ".git": "gitdir: ../.git/modules/sub\n", "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status"], sub);
    expect(r.code).toBe(0);
  });

  it("R22: la búsqueda no sube más allá de HOME (seguridad §6)", async () => {
    const home = await carpetaTemporal("home");
    await escribir(home, { "kairos.json": '{"version":1,"tracks":["no-existe.md"]}', "sub/ROADMAP.md": SIMPLE });
    const antes = process.env.HOME;
    process.env.HOME = home;
    try {
      const r = await ejecutar(["status", "--dry-run"], join(home, "sub"), { env: { ...process.env, HOME: home } });
      expect(r.code, r.stderr).toBe(0);
      expect(JSON.parse(r.stdout).tracks[0].file).toBe("ROADMAP.md");
    } finally {
      process.env.HOME = antes;
    }
  });

  it("R11: kairos.json con detail full y --detail summary → gana la opción", async () => {
    const dir = await proyecto({ "kairos.json": '{"version":1,"detail":"full"}', "ROADMAP.md": SIMPLE });
    const conOpcion = JSON.parse((await ejecutar(["status", "--dry-run", "--detail", "summary"], dir)).stdout);
    expect(conOpcion.detail).toBe("summary");
    expect("tasks" in conOpcion.tracks[0].milestones[0]).toBe(false);
    const sinOpcion = JSON.parse((await ejecutar(["status", "--dry-run"], dir)).stdout);
    expect(sinOpcion.detail).toBe("full");
    expect(sinOpcion.tracks[0].milestones[0].tasks).toHaveLength(2);
  });

  it("kairos.json inválido → salida 1 con el error de §1.9", async () => {
    const dir = await proyecto({ "kairos.json": "{version:1}", "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toMatch(/^Error: kairos\.json no es JSON válido \(línea \d+, columna \d+\)\.\n$/);
    expect(r.stdout).toBe("");
  });

  it("kairos.json con token → salida 1 y el valor nunca aparece", async () => {
    const dir = await proyecto({ "kairos.json": '{"version":1,"token":"kb_valor_secreto"}', "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(
      "Error: kairos.json tiene la clave «token». Los secretos no van en kairos.json porque se versiona; quítala.",
    );
    expect(r.stderr + r.stdout).not.toContain("kb_valor_secreto");
  });

  it("clave desconocida en kairos.json → aviso y salida 0", async () => {
    const dir = await proyecto({ "kairos.json": '{"version":1,"colour":"red"}', "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(0);
    expect(lineas(r.stderr)).toContain("Aviso: clave desconocida en kairos.json: «colour». Se ignora.");
    expect(JSON.stringify(JSON.parse(r.stdout))).not.toContain("colour");
  });

  it("pistas con distinto proyecto → salida 1 y el bloque exacto de §1.9", async () => {
    const dir = await proyecto(
      {
        "kairos.json": '{"version":1,"tracks":["ROADMAP.md","api/ROADMAP.md"]}',
        "ROADMAP.md": "---\nproyecto: Mi proyecto\n---\n",
        "api/ROADMAP.md": "## H0 — x\n",
      },
      "api",
    );
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain(
      [
        "Error: las pistas no son del mismo proyecto:",
        "  ROADMAP.md → «Mi proyecto»",
        "  api/ROADMAP.md → «api» (nombre de la carpeta; falta «proyecto:»)",
        "Usa el mismo «proyecto:» en el frontmatter de todas las pistas.",
      ].join("\n"),
    );
  });
});

describe("kairos status --dry-run: salida", () => {
  it("R7: stdout es solo el JSON, valida con el schema y respeta el orden de claves; avisos solo en stderr", async () => {
    const dir = await proyecto({ "ROADMAP.md": "## H0 — Base [límite 2027-02-30]\n- [ ] t\n" });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(0);
    const s = JSON.parse(r.stdout);
    expect(r.stdout).toBe(JSON.stringify(s, null, 2) + "\n");
    const v = await validarConSchema(s);
    expect(v.errores).toBeNull();
    expect(Object.keys(s)).toEqual(["schema", "generated_at", "today", "detail", "reader", "project", "tracks", "warnings"]);
    expect(s.generated_at).toBe(GENERADO_ESPERADO);
    expect(s.today).toBe("2026-12-16");
    expect(r.stdout).not.toContain("Aviso");
    expect(r.stderr).toContain("Aviso: ");
  });

  it("R8: un aviso del lector va en warnings y en stderr con el formato <file>:<línea>", async () => {
    // Línea 5: el encabezado con fecha imposible (30 de febrero).
    const dir = await proyecto({ "ROADMAP.md": "---\nproyecto: Demo\n---\n\n## H0 — Base [límite 2027-02-30]\n- [ ] t\n" });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(0);
    const s = JSON.parse(r.stdout);
    expect(s.warnings).toHaveLength(1);
    expect(s.warnings[0]).toMatchObject({ file: "ROADMAP.md", line: 5 });
    expect(lineas(r.stderr)).toContain(`Aviso: ROADMAP.md:5: ${s.warnings[0].message}`);
  });

  it("R9: --dry-run con una tarea de 600 caracteres → salida 1, stdout vacío y el mensaje de límites", async () => {
    const dir = await proyecto({ "ROADMAP.md": `${SIMPLE}- [ ] ${"a".repeat(600)}\n` });
    const r = await ejecutar(["status", "--dry-run", "--detail", "full"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    const ls = lineas(r.stderr);
    expect(ls).toContain("Error: el snapshot no cumple kairos.snapshot/v1 y no se generó:");
    expect(ls).toContain("  tracks[0].milestones[0].tasks[2].text (ROADMAP.md): tiene 600 caracteres; el máximo es 500.");
    expect(ls.at(-1)).toBe("Corrige el ROADMAP y vuelve a intentarlo.");
  });

  it("R10: sin --dry-run, tarea de 600 caracteres → salida 0, resumen y «no se podría enviar» en stderr", async () => {
    const dir = await proyecto({ "ROADMAP.md": `---\nproyecto: Demo\n---\n## H0 — Base\n- [ ] ${"a".repeat(600)}\n` });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Demo: 0 %");
    expect(lineas(r.stderr)).toContain("Aviso: este snapshot no se podría enviar:");
    expect(lineas(r.stderr)).toContain("  tracks[0].next.task (ROADMAP.md): tiene 600 caracteres; el máximo es 500.");
  });

  it("R16: dos ejecuciones seguidas con el mismo now dan el mismo JSON byte a byte", async () => {
    const dir = await proyecto({ "ROADMAP.md": EJEMPLO_ROADMAP });
    const a = await ejecutar(["status", "--dry-run", "--detail", "full"], dir);
    const b = await ejecutar(["status", "--dry-run", "--detail", "full"], dir);
    expect(a.code).toBe(0);
    expect(b.stdout).toBe(a.stdout);
  });

  it("R17: el snapshot nunca lleva la ruta absoluta, la rama ni el asunto del commit; git solo con rev-parse", async () => {
    const dir = await proyecto({ "ROADMAP.md": EJEMPLO_ROADMAP });
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": blobSha(EJEMPLO_ROADMAP) } });
    const r = await ejecutar(["status", "--dry-run"], dir, { git: g.run });
    expect(r.code).toBe(0);
    expect(r.stdout).not.toContain(dir);
    expect(r.stdout).not.toContain(await realpath(dir));
    expect(r.stdout).not.toContain("mi-proyecto/");
    const s = JSON.parse(r.stdout);
    expect(s.commit).toBe(SHA40);
    expect(Object.keys(s)).not.toContain("branch");
    expect(g.llamadas.length).toBeGreaterThan(0);
    for (const l of g.llamadas) expect(l.args[0]).toBe("rev-parse");
  });

  it("commit omitido por cambios sin commit → aviso en stderr y sin clave commit", async () => {
    const dir = await proyecto({ "ROADMAP.md": EJEMPLO_ROADMAP });
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": blobSha("otra versión\n") } });
    const r = await ejecutar(["status", "--dry-run"], dir, { git: g.run });
    expect(r.code).toBe(0);
    expect(lineas(r.stderr)).toContain("Aviso: no se incluye el commit porque ROADMAP.md tiene cambios sin commit.");
    expect("commit" in JSON.parse(r.stdout)).toBe(false);
  });

  it("pista que no está en el último commit (p. ej. excluida de git) → sin commit y sin aviso", async () => {
    const dir = await proyecto({ "ROADMAP.md": EJEMPLO_ROADMAP });
    const g = gitFalso({ head: SHA40, blobs: {} });
    const r = await ejecutar(["status", "--dry-run"], dir, { git: g.run });
    expect(r.code).toBe(0);
    expect(r.stderr).not.toMatch(/último commit/);
    expect("commit" in JSON.parse(r.stdout)).toBe(false);
  });
});

describe("kairos status: avisos del CLI", () => {
  it("pista sin hitos → aviso y salida 0", async () => {
    const dir = await proyecto({ "ROADMAP.md": "---\nproyecto: Demo\n---\n" });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(0);
    expect(lineas(r.stderr)).toContain(
      "Aviso: ROADMAP.md no tiene hitos (líneas «## H0 …»), así que su avance queda vacío.",
    );
    expect(lineas(r.stdout)[0]).toBe("Demo: sin casillas (alcance borrador)");
  });

  it("nombre tomado de la carpeta → aviso (seguridad §7)", async () => {
    const dir = await proyecto({ "ROADMAP.md": "## H0 — x\n- [ ] t\n" });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(0);
    expect(lineas(r.stderr)).toContain(
      "Aviso: el proyecto se llama «mi-proyecto» por el nombre de la carpeta; ponle «proyecto:» en el ROADMAP si prefieres otro nombre en el tablero.",
    );
  });

  it("varias pistas sin pista: → aviso con el número", async () => {
    const dir = await proyecto({
      "kairos.json": '{"version":1,"tracks":["a.md","b.md","c.md"]}',
      "a.md": SIMPLE,
      "b.md": SIMPLE,
      "c.md": SIMPLE,
    });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(0);
    expect(lineas(r.stderr)).toContain(
      "Aviso: 3 pistas no tienen «pista:» en su frontmatter; el tablero solo las distinguirá por archivo.",
    );
  });

  it("más de 100 avisos del lector: 100 en stderr y la línea de los que faltan", async () => {
    const texto = Array.from({ length: 150 }, (_, i) => `## H${i} — Hito ${i} [límite 2027-02-30]`).join("\n") + "\n";
    const dir = await proyecto({ "ROADMAP.md": texto });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(0);
    const avisosLector = lineas(r.stderr).filter((l) => l.startsWith("Aviso: ROADMAP.md:"));
    expect(avisosLector).toHaveLength(100);
    expect(lineas(r.stderr)).toContain("Aviso: hay 50 avisos más que no se incluyen en el snapshot (máximo 100).");
  });
});

describe("kairos status (resumen para humanos)", () => {
  it("R12: el ejemplo del spec da el texto exacto de §1.7", async () => {
    const dir = await proyecto({ "ROADMAP.md": EJEMPLO_ROADMAP });
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": blobSha(EJEMPLO_ROADMAP) } });
    const r = await ejecutar(["status"], dir, { git: g.run });
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    expect(r.stdout).toBe(
      [
        "Mi proyecto: 17 % (alcance definido)",
        "",
        "ROADMAP.md: 17 %",
        "  H0 — Base: 20 % (1 de 3) · límite 2027-01-31, a tiempo",
        "  H1 — Entrega: 0 % (0 de 1) · límite 2027-03-15 firme, a tiempo",
        "  Siguiente tarea: Tarea con más peso (H0 — Base)",
        "  Externas pendientes: Respuesta del cliente",
        "",
        "Hoy 2026-12-16 · detalle summary · commit a1b2c3d",
        "Para ver el JSON que se enviaría: kairos status --dry-run",
        "",
      ].join("\n"),
    );
  });

  it("R12 en JSON: --dry-run del ejemplo es el ejemplo del spec con commit completo", async () => {
    const dir = await proyecto({ "ROADMAP.md": EJEMPLO_ROADMAP });
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": blobSha(EJEMPLO_ROADMAP) } });
    const r = await ejecutar(["status", "--dry-run", "--detail", "full"], dir, { git: g.run });
    const esperado = await leerEjemplo("snapshot-full.json");
    const s = JSON.parse(r.stdout);
    esperado.reader.version = s.reader.version; // se compara aparte, en packages/roadmap
    esperado.commit = SHA40;
    expect(s).toEqual(esperado);
  });

  it("R13: pista con estado pausado y pista api → «Pista api (…): N % · pausada»", async () => {
    const dir = await proyecto({ "ROADMAP.md": "---\nproyecto: Demo\npista: api\nestado: pausado\n---\n## H0 — x\n- [x] a\n- [ ] b\n" });
    const r = await ejecutar(["status"], dir);
    expect(lineas(r.stdout)).toContain("Pista api (ROADMAP.md): 50 % · pausada");
  });

  it("R14: todas las tareas hechas → 100 % y «Todo listo»", async () => {
    const dir = await proyecto({ "ROADMAP.md": "---\nproyecto: Demo\n---\n## H0 — x\n- [x] a\n- [X] b (peso 0,5)\n" });
    const r = await ejecutar(["status"], dir);
    expect(lineas(r.stdout)[0]).toBe("Demo: 100 % (alcance borrador)");
    expect(lineas(r.stdout)).toContain("  Todo listo: no quedan tareas pendientes.");
  });

  it("R15: siguiente hito solo con externas y otro posterior con tarea propia", async () => {
    const dir = await proyecto({
      "ROADMAP.md":
        "---\nproyecto: Demo\n---\n## H0 — Espera\n- [x] hecha\n- [ ] Firma [externo]\n## H1 — Sin fecha\n## H2 — Luego\n- [ ] Preparar demo\n",
    });
    const r = await ejecutar(["status"], dir);
    const ls = lineas(r.stdout);
    expect(ls).toContain("  Esperando a terceros: Firma");
    expect(ls).toContain("  Mientras tanto: Preparar demo (H2 — Luego)");
    expect(r.stdout).not.toContain("Externas pendientes");
  });

  it("sin git: pie con «sin commit»", async () => {
    const dir = await proyecto({ "ROADMAP.md": SIMPLE });
    const r = await ejecutar(["status"], dir);
    expect(lineas(r.stdout)).toContain("Hoy 2026-12-16 · detalle summary · sin commit");
  });

  it("--today cambia la fecha del pie y los estados", async () => {
    const dir = await proyecto({ "ROADMAP.md": EJEMPLO_ROADMAP });
    const r = await ejecutar(["status", "--today", "2027-02-01"], dir);
    const ls = lineas(r.stdout);
    expect(ls).toContain("  H0 — Base: 20 % (1 de 3) · límite 2027-01-31, vencido");
    expect(ls).toContain("  H1 — Entrega: 0 % (0 de 1) · límite 2027-03-15 firme, en riesgo");
    expect(ls).toContain("Hoy 2027-02-01 · detalle summary · sin commit");
  });
});

describe("kairos status: lectura segura (seguridad §3)", () => {
  it("R18: ROADMAP.md es un symlink a ../fuera.md → salida 1, «apunta fuera del proyecto», stdout vacío", async () => {
    const dir = await proyecto({ "../fuera.md": SIMPLE });
    await symlink("../fuera.md", join(dir, "ROADMAP.md"));
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain(
      "Error: «ROADMAP.md» apunta fuera del proyecto; Kairos solo lee archivos dentro de la raíz.\n",
    );
  });

  it("R18: carpeta intermedia que es un symlink fuera de la raíz → también se rechaza", async () => {
    const dir = await proyecto({ "../afuera/ROADMAP.md": SIMPLE, "kairos.json": '{"version":1,"tracks":["docs/ROADMAP.md"]}' });
    await symlink("../afuera", join(dir, "docs"));
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("Error: «docs/ROADMAP.md» apunta fuera del proyecto");
  });

  it("R18: un hermano con el mismo prefijo no cuenta como dentro (mi-proyecto vs mi-proyecto-2)", async () => {
    const dir = await proyecto({ "../mi-proyecto-2/ROADMAP.md": SIMPLE });
    await symlink("../mi-proyecto-2/ROADMAP.md", join(dir, "ROADMAP.md"));
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("apunta fuera del proyecto");
  });

  it("R19: ROADMAP.md es un FIFO → salida 1 sin colgarse", async () => {
    const dir = await proyecto({});
    execFileSync("mkfifo", [join(dir, "ROADMAP.md")]);
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("Error: «ROADMAP.md» no es un archivo.\n");
  }, 5_000);

  it("R20: symlink dentro de la raíz (ROADMAP.md -> docs/plan.md) es válido", async () => {
    const dir = await proyecto({ "docs/plan.md": SIMPLE });
    await symlink("docs/plan.md", join(dir, "ROADMAP.md"));
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(0);
    const s = JSON.parse(r.stdout);
    expect(s.tracks[0].file).toBe("ROADMAP.md");
    expect(s.project.name).toBe("Demo");
  });

  it("límite de 1 MiB: 1 048 576 bytes se leen; 1 048 577 no", async () => {
    const cabecera = "---\nproyecto: Demo\n---\n## H0 — x\n- [ ] t\n";
    const relleno = (total: number) => cabecera + "a".repeat(total - Buffer.byteLength(cabecera));
    const dir = await proyecto({ "ROADMAP.md": relleno(1024 * 1024) });
    expect((await ejecutar(["status"], dir)).code).toBe(0);
    await writeFile(join(dir, "ROADMAP.md"), relleno(1024 * 1024 + 1));
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("Error: «ROADMAP.md» pesa más de 1 MiB.\n");
    expect(r.stdout).toBe("");
  });
});

describe("kairos status: saneado de la terminal (seguridad §4)", () => {
  it("R21: una tarea con \\x1b[31m → el resumen lleva \\u{1B}[31m literal y ningún byte 0x1B", async () => {
    const dir = await proyecto({ "ROADMAP.md": "---\nproyecto: Demo\n---\n## H0 — x\n- [ ] rojo \u001b[31m aquí\n" });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("rojo \\u{1B}[31m aquí");
    expect(r.stdout).not.toContain("\u001b");
  });

  it("los avisos en stderr también se sanean (valor de frontmatter con ESC y bidi)", async () => {
    const dir = await proyecto({
      "ROADMAP.md": "---\nproyecto: Demo\nestado: \u001b[2J\u202Emal\n---\n## H0 — x [límite 2027-02-30 \u001b]0;titulo\u0007]\n- [ ] t\n",
    });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(0);
    expect(r.stderr).not.toMatch(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/);
    expect(r.stdout).not.toMatch(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/);
  });

  it("los errores con texto de kairos.json se sanean (ruta con ESC)", async () => {
    const dir = await proyecto({ "kairos.json": JSON.stringify({ version: 1, tracks: ["falta\u001b[31m.md"] }) });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).not.toContain("\u001b");
    expect(r.stderr).toContain("\\u{1B}");
  });

  it("el JSON de --dry-run no se sanea: lleva el escape de JSON y el texto original", async () => {
    const dir = await proyecto({ "ROADMAP.md": "---\nproyecto: Demo\n---\n## H0 — x\n- [ ] rojo \u001b[31m\n" });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout).not.toContain("\u001b");
    expect(JSON.parse(r.stdout).tracks[0].next.task).toBe("rojo \u001b[31m");
    expect(await readFile(join(dir, "ROADMAP.md"), "utf8")).toContain("\u001b");
  });
});
