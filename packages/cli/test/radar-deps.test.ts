// CLI y dependencias para el radar (diseño h2-diseno.md §1.2, §1.4, §1.5, §3 B12–B16 y §4 C1–C8; S10).
import { mkdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ejecutar, lineas, limpiarTemporales, validarConSchema } from "./ayuda.js";
import { ID, SIMPLE, creado, ejecutarH1, fetchFalso, proyecto, vinculado } from "./ayuda-h1.js";

afterEach(limpiarTemporales);

const PNPM = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      react:
        specifier: ^19.0.0
        version: 19.0.0
      biblioteca-a:
        specifier: link:../a
        version: link:../a
      biblioteca-b:
        specifier: file:../b
        version: file:../b
    devDependencies:
      vitest:
        specifier: ^2.0.0
        version: 2.1.4(@types/node@22.0.0)
      biblioteca-c:
        specifier: link:../c
        version: link:../c
`;
const REQS = "requests==2.31.0\nDjango>=4\n";
// pnpm: react (prod), vitest (dev); requirements: requests 2.31.0 y django null. Omitidas: a, b, c (3).
const LINEA =
  'Dependencias para el radar: 4 (npm 2, PyPI 2), leídas de pnpm-lock.yaml y requirements.txt. Desactívalo con "radar": {"deps": false} en kairos.json. Se omitieron 3 locales, de git o sin versión válida.';
const LINEA_SOLO_NPM =
  'Dependencias para el radar: 2 (npm 2), leídas de pnpm-lock.yaml. Desactívalo con "radar": {"deps": false} en kairos.json. Se omitieron 3 locales, de git o sin versión válida.';
const PREFIJO = "Dependencias para el radar";

const porNombre = (a: any[]) => [...a].sort((x, y) => (x.name < y.name ? -1 : 1));

async function conLocks(config: Record<string, unknown> | null = { version: 1 }, extra: Record<string, string> = {}) {
  return proyecto(config, { "ROADMAP.md": SIMPLE, "pnpm-lock.yaml": PNPM, "requirements.txt": REQS, ...extra });
}

describe("C1: status --dry-run con dependencias", () => {
  it("el JSON lleva dependencies (válido contra el schema) y stderr la línea informativa", async () => {
    const dir = await conLocks();
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code, r.stderr).toBe(0);
    const s = JSON.parse(r.stdout);
    expect(porNombre(s.dependencies)).toEqual([
      { ecosystem: "PyPI", name: "django", version: null, dev: false },
      { ecosystem: "npm", name: "react", version: "19.0.0", dev: false },
      { ecosystem: "PyPI", name: "requests", version: "2.31.0", dev: false },
      { ecosystem: "npm", name: "vitest", version: "2.1.4", dev: true },
    ]);
    expect((await validarConSchema(s)).ok).toBe(true);
    expect(lineas(r.stderr)).toContain(LINEA);
  });

  it("solo npm: orden exacto (producción primero) y línea sin PyPI", async () => {
    const dir = await proyecto({ version: 1 }, { "ROADMAP.md": SIMPLE, "pnpm-lock.yaml": PNPM });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(JSON.parse(r.stdout).dependencies).toEqual([
      { ecosystem: "npm", name: "react", version: "19.0.0", dev: false },
      { ecosystem: "npm", name: "vitest", version: "2.1.4", dev: true },
    ]);
    expect(lineas(r.stderr)).toContain(LINEA_SOLO_NPM);
  });

  it("ninguna ruta ni referencia local llega al JSON ni a stderr", async () => {
    const dir = await conLocks();
    const r = await ejecutar(["status", "--dry-run"], dir);
    for (const prohibido of ["biblioteca-", "link:", "file:", "../a"]) {
      expect(r.stdout).not.toContain(prohibido);
      expect(r.stderr).not.toContain(prohibido);
    }
  });

  it("sin dry-run, status no cambia: no hay línea de dependencias", async () => {
    const dir = await conLocks();
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(0);
    expect(r.stderr).not.toContain(PREFIJO);
  });
});

describe("C2: push --dry-run y status --dry-run dan los mismos bytes", () => {
  it("mismo stdout; push --dry-run también muestra la línea", async () => {
    const { dir, home } = await vinculado({ version: 1, project_id: ID }, { "ROADMAP.md": SIMPLE, "pnpm-lock.yaml": PNPM, "requirements.txt": REQS });
    const a = await ejecutar(["status", "--dry-run"], dir);
    const b = await ejecutarH1(["push", "--dry-run"], dir, { home });
    expect(b.code, b.stderr).toBe(0);
    expect(b.stdout).toBe(a.stdout);
    expect(JSON.parse(b.stdout).dependencies).toHaveLength(4);
    expect(lineas(b.stderr)).toContain(LINEA);
    expect(b.fetchLlamado).toBe(0);
  });
});

describe("C3/B14: radar.deps en kairos.json", () => {
  it("deps:false → sin campo, sin línea y sin leer lockfiles (un lockfile roto no da aviso)", async () => {
    const dir = await conLocks({ version: 1, radar: { deps: false } }, { "package-lock.json": "{ roto" });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout)).not.toHaveProperty("dependencies");
    expect(r.stderr).not.toContain(PREFIJO);
    expect(r.stderr).not.toContain("no se pudo leer");
  });

  it.each([
    ["sin radar", { version: 1 }],
    ["radar vacío", { version: 1, radar: {} }],
    ["deps true", { version: 1, radar: { deps: true } }],
  ])("%s → lee las dependencias (D3 a)", async (_n, config) => {
    const dir = await conLocks(config);
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).dependencies).toHaveLength(4);
    expect(r.stderr).toContain(PREFIJO);
  });

  it("el push con deps:false envía el cuerpo sin dependencies", async () => {
    const { dir, home } = await vinculado({ version: 1, project_id: ID, radar: { deps: false } }, { "ROADMAP.md": SIMPLE, "pnpm-lock.yaml": PNPM });
    const srv = fetchFalso(() => creado());
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(srv.peticiones[0]!.body)).not.toHaveProperty("dependencies");
    expect(r.stderr).not.toContain(PREFIJO);
  });
});

describe("C4: errores y avisos de radar en kairos.json (§1.2)", () => {
  it.each([
    ['"sí"', '«radar» en kairos.json debe ser un objeto, por ejemplo {"deps": false}.'],
    ["true", '«radar» en kairos.json debe ser un objeto, por ejemplo {"deps": false}.'],
    ["[]", '«radar» en kairos.json debe ser un objeto, por ejemplo {"deps": false}.'],
    ["null", '«radar» en kairos.json debe ser un objeto, por ejemplo {"deps": false}.'],
    ['{"deps": "no"}', "«radar.deps» en kairos.json debe ser true o false."],
    ['{"deps": 0}', "«radar.deps» en kairos.json debe ser true o false."],
    ['{"deps": null}', "«radar.deps» en kairos.json debe ser true o false."],
  ])("radar = %s → salida 1 con el mensaje exacto", async (valor, mensaje) => {
    const dir = await proyecto(null, { "ROADMAP.md": SIMPLE, "kairos.json": `{"version":1,"radar":${valor}}` });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(lineas(r.stderr)).toContain(`Error: ${mensaje}`);
  });

  it("otra subclave → aviso y se ignora", async () => {
    const dir = await proyecto({ version: 1, radar: { deps: true, otra: 1 } });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code, r.stderr).toBe(0);
    expect(lineas(r.stderr)).toContain("Aviso: clave desconocida en kairos.json: «radar.otra». Se ignora.");
  });

  it("una subclave secreta de radar da el mismo error que una clave secreta de primer nivel", async () => {
    const dir = await proyecto(null, { "ROADMAP.md": SIMPLE, "kairos.json": '{"version":1,"radar":{"token":"x"}}' });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("Los secretos no van en kairos.json porque se versiona; quítala.");
    expect(r.stderr).not.toContain("x\n");
  });

  it("radar es una clave conocida: no da aviso de clave desconocida", async () => {
    const dir = await proyecto({ version: 1, radar: { deps: false } });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.stderr).not.toContain("clave desconocida");
  });
});

describe("C5/B13: lockfile corrupto, symlink o FIFO", () => {
  it("lockfile corrupto → salida 0, aviso con el nombre fijo y sin texto del archivo", async () => {
    const dir = await proyecto({ version: 1 }, { "ROADMAP.md": SIMPLE, "package-lock.json": '{"valor-secreto-777": ' });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout)).not.toHaveProperty("dependencies");
    expect(lineas(r.stderr)).toContain("Aviso: no se pudo leer package-lock.json (formato no reconocido); se omiten sus dependencias.");
    expect(r.stderr).not.toContain("secreto");
  });

  it("un symlink a otro archivo: aviso y nada de su contenido; el push no se bloquea", async () => {
    const { dir, home } = await vinculado();
    const fuera = join(dir, "..", "fuera-" + Date.now());
    await mkdir(fuera, { recursive: true });
    await writeFile(join(fuera, "s.txt"), "TOKEN = abc-ejemplo-999\n");
    await symlink(join(fuera, "s.txt"), join(dir, "requirements.txt"));
    const srv = fetchFalso(() => creado());
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(srv.peticiones).toHaveLength(1);
    expect(srv.peticiones[0]!.body).not.toContain("abc-ejemplo");
    expect(r.stderr).toContain("no se pudo leer requirements.txt");
    expect(r.stderr).not.toContain("abc-ejemplo");
  });

  it("lockfile no soportado (yarn.lock) → aviso", async () => {
    const dir = await proyecto({ version: 1 }, { "ROADMAP.md": SIMPLE, "yarn.lock": "# yarn lockfile v1\n" });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(0);
    expect(lineas(r.stderr)).toContain("Aviso: yarn.lock no está soportado todavía para el radar; se omiten sus dependencias.");
  });
});

describe("C6: --quiet y --hook callan la línea y los avisos", () => {
  it("push --quiet", async () => {
    const { dir, home } = await vinculado({ version: 1, project_id: ID }, { "ROADMAP.md": SIMPLE, "pnpm-lock.yaml": PNPM, "yarn.lock": "x\n" });
    const r = await ejecutarH1(["push", "--quiet"], dir, { home, fetch: fetchFalso(() => creado()).fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).not.toContain(PREFIJO);
    expect(r.stderr).not.toContain("yarn.lock");
  });

  it("push --hook", async () => {
    const { dir, home } = await vinculado({ version: 1, project_id: ID }, { "ROADMAP.md": SIMPLE, "pnpm-lock.yaml": PNPM, "yarn.lock": "x\n" });
    const r = await ejecutarH1(["push", "--hook"], dir, { home, fetch: fetchFalso(() => creado()).fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).not.toContain(PREFIJO);
    expect(r.stderr).not.toContain("yarn.lock");
  });
});

describe("C7: «no se encontró» solo con --dry-run", () => {
  const NO_ENCONTRADO =
    "Dependencias para el radar: no se encontró pnpm-lock.yaml, package-lock.json, poetry.lock ni requirements.txt en la raíz; no se envía ninguna.";

  it("status --dry-run y push --dry-run sin lockfiles: la línea sale y no hay campo", async () => {
    const { dir, home } = await vinculado();
    const a = await ejecutar(["status", "--dry-run"], dir);
    expect(lineas(a.stderr)).toContain(NO_ENCONTRADO);
    expect(JSON.parse(a.stdout)).not.toHaveProperty("dependencies");
    const b = await ejecutarH1(["push", "--dry-run"], dir, { home });
    expect(lineas(b.stderr)).toContain(NO_ENCONTRADO);
  });

  it("push normal sin lockfiles: no hay línea de dependencias", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(() => creado()).fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).not.toContain(PREFIJO);
  });
});

describe("C8/B7: push normal y dependencies_stored", () => {
  const LINEA_APAGADO = " El radar de este proyecto está apagado: el servidor no las guardó.";
  const montar = () => vinculado({ version: 1, project_id: ID }, { "ROADMAP.md": SIMPLE, "pnpm-lock.yaml": PNPM, "requirements.txt": REQS });
  const respuesta = (extra: Record<string, unknown>) => () =>
    Response.json({ status: "created", project_id: ID, received_at: "2026-12-16T16:00:00.000Z", ...extra }, { status: 201 });

  it("push normal muestra la línea y envía los mismos bytes que status --dry-run", async () => {
    const { dir, home } = await montar();
    const srv = fetchFalso(respuesta({ dependencies_stored: true }));
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(srv.peticiones[0]!.body).toBe((await ejecutar(["status", "--dry-run"], dir)).stdout);
    expect(lineas(r.stderr)).toContain(LINEA);
  });

  it("dependencies_stored:false agrega que el radar está apagado", async () => {
    const { dir, home } = await montar();
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(respuesta({ dependencies_stored: false })).fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(lineas(r.stderr)).toContain(LINEA + LINEA_APAGADO);
  });

  it("respuesta sin el campo (servidor viejo) o con true: sin el agregado", async () => {
    for (const extra of [{}, { dependencies_stored: true }]) {
      const { dir, home } = await montar();
      const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(respuesta(extra)).fetch });
      expect(r.stderr).not.toContain("El radar de este proyecto está apagado");
    }
  });

  it("un valor que no es booleano no se toma como «apagado»", async () => {
    const { dir, home } = await montar();
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(respuesta({ dependencies_stored: "no" })).fetch });
    expect(r.code).toBe(0);
    expect(r.stderr).not.toContain("El radar de este proyecto está apagado");
  });
});

describe("S10/B12: respaldo de 128 KiB", () => {
  const AVISO = "Aviso: el snapshot con dependencias supera 128 KiB; se envía sin ellas.";

  async function grande() {
    let roadmap = "---\nproyecto: Grande\n---\n";
    for (let m = 0; m < 20; m++) {
      roadmap += `## H${m} — Hito número ${m}\n`;
      for (let t = 0; t < 25; t++) roadmap += `- [${t % 2 ? "x" : " "}] Tarea ${m}-${t} ${"x".repeat(60)}\n`;
    }
    let pnpm = "lockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n";
    for (let i = 0; i < 400; i++) {
      pnpm += `      paquete-de-ejemplo-${String(i).padStart(4, "0")}:\n        specifier: ^1.0.0\n        version: 1.0.${i}\n`;
    }
    const base = { "ROADMAP.md": roadmap };
    const { dir, home } = await vinculado({ version: 1, project_id: ID, detail: "full" }, { ...base, "pnpm-lock.yaml": pnpm });
    const sin = await proyecto({ version: 1, detail: "full", radar: { deps: false } }, base);
    return { dir, home, sin };
  }

  it("con dependencias pasa de 128 KiB: se envía sin ellas, con aviso, y el resto igual", async () => {
    const { dir, sin } = await grande();
    const solo = await ejecutar(["status", "--dry-run"], sin);
    expect(solo.code, solo.stderr).toBe(0);
    // Precondición: el snapshot sin dependencias cabe, pero con 400 dependencias (≥ 30 KB) ya no.
    expect(Buffer.byteLength(solo.stdout)).toBeGreaterThan(100_000);
    expect(Buffer.byteLength(solo.stdout)).toBeLessThan(128 * 1024);

    const dry = await ejecutar(["status", "--dry-run"], dir);
    expect(dry.code, dry.stderr).toBe(0);
    expect(JSON.parse(dry.stdout)).not.toHaveProperty("dependencies");
    expect(lineas(dry.stderr)).toContain(AVISO);
    expect(dry.stdout).toBe(solo.stdout);
  });

  it("push y --dry-run envían los mismos bytes (sin dependencias) y push avisa", async () => {
    const { dir, home } = await grande();
    const dry = await ejecutarH1(["push", "--dry-run"], dir, { home });
    const srv = fetchFalso(() => creado());
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(srv.peticiones[0]!.body).toBe(dry.stdout);
    expect(srv.peticiones[0]!.body).not.toContain('"dependencies"');
    expect(lineas(r.stderr)).toContain(AVISO);
  });

  it("--quiet calla el aviso del respaldo", async () => {
    const { dir, home } = await grande();
    const r = await ejecutarH1(["push", "--quiet"], dir, { home, fetch: fetchFalso(() => creado()).fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).not.toContain("supera 128 KiB");
  });
});

describe("dependencias truncadas (B11, §1.5)", () => {
  it("612 dependencias → 500 enviadas y la línea lo dice", async () => {
    let pnpm = "lockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n";
    for (let i = 0; i < 612; i++) pnpm += `      p${String(i).padStart(4, "0")}:\n        specifier: ^1.0.0\n        version: 1.0.0\n`;
    const dir = await proyecto({ version: 1 }, { "ROADMAP.md": SIMPLE, "pnpm-lock.yaml": pnpm });
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).dependencies).toHaveLength(500);
    expect(lineas(r.stderr).some((l) => l.includes("Se enviarán 500 de 612 (primero las de producción)."))).toBe(true);
  });
});
