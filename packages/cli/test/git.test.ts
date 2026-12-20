// Pruebas de gitCommit (diseño cli-h0 §2.3 y §5.5, reemplazados por cli-h0-seguridad.md §1):
// solo `git rev-parse`, nunca `git status`/`diff`; el blob de cada pista se compara con el hash calculado en Node.
// cli-h0-seguridad-impl.md B2: `gitCommit(root, tracks: { file, bytes }[], run)` recibe los mismos bytes que se
// usaron para el snapshot y no relee el disco (sustituye el punto 3 de cli-h0-decisiones.md).
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import * as io from "../src/io.js";
import { gitCommit } from "../src/io.js";
import { AQUI, SHA40, blobSha, carpetaTemporal, escribir, gitFalso, limpiarTemporales, validarConSchema } from "./ayuda.js";

const ROADMAP = "## H0 — Base\n- [ ] Tarea\n";
const ROADMAP_BLOB = blobSha(ROADMAP);

afterEach(limpiarTemporales);

/** Pistas con los bytes leídos del disco, como las entrega `readTracks` (B2). */
async function pistas(root: string, files: string[]): Promise<{ file: string; bytes: Buffer }[]> {
  const out: { file: string; bytes: Buffer }[] = [];
  for (const file of files) out.push({ file, bytes: await readFile(join(root, file)) });
  return out;
}

async function raizCon(archivos: Record<string, string> = { "ROADMAP.md": ROADMAP }): Promise<string> {
  const dir = await carpetaTemporal();
  await escribir(dir, archivos);
  return dir;
}

function soloRevParse(llamadas: { args: string[] }[]) {
  for (const l of llamadas) {
    expect(l.args[0]).toBe("rev-parse");
    expect(l.args).not.toContain("status");
    expect(l.args).not.toContain("diff");
  }
}

describe("blobSha de las pruebas (control)", () => {
  it("coincide con el id conocido de git para «hello\\n»", () => {
    // `printf 'hello\n' | git hash-object --stdin` = ce013625030ba8dba906f756967f9e9ca394464a
    expect(blobSha("hello\n")).toBe("ce013625030ba8dba906f756967f9e9ca394464a");
  });
});

describe("gitCommit con un GitRunner falso", () => {
  it("G1: rev-parse de HEAD falla (sin git o sin repo) → sin commit y sin nota", async () => {
    const root = await raizCon();
    const g = gitFalso({ head: null });
    expect(await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run)).toEqual({});
    soloRevParse(g.llamadas);
  });

  it("G2: HEAD de 40 y blob igual a los bytes leídos → commit = SHA de 40", async () => {
    const root = await raizCon();
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": ROADMAP_BLOB } });
    expect(await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run)).toEqual({ commit: SHA40 });
    soloRevParse(g.llamadas);
  });

  it("G2: usa rev-parse --verify --quiet HEAD^{commit} y <SHA>:./<pista>, con cwd = raíz", async () => {
    const root = await raizCon({ "docs/ROADMAP.md": ROADMAP });
    const g = gitFalso({ head: SHA40, blobs: { "docs/ROADMAP.md": ROADMAP_BLOB } });
    await gitCommit(root, await pistas(root, ["docs/ROADMAP.md"]), g.run);
    expect(g.llamadas.map((l) => l.args)).toContainEqual(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]);
    expect(g.llamadas.map((l) => l.args)).toContainEqual(["rev-parse", "--verify", "--quiet", `${SHA40}:./docs/ROADMAP.md`]);
    for (const l of g.llamadas) expect(l.cwd).toBe(root);
  });

  it("G3: el archivo difiere del blob del commit → sin commit, nota de cambios sin commit", async () => {
    const root = await raizCon({ "ROADMAP.md": ROADMAP + "- [ ] Nueva\n" });
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": ROADMAP_BLOB } });
    expect(await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run)).toEqual({
      note: "no se incluye el commit porque ROADMAP.md tiene cambios sin commit.",
    });
    soloRevParse(g.llamadas);
  });

  it("G4: la pista no está en el commit (nueva, sin seguimiento o excluida de git) → sin commit y sin nota", async () => {
    const root = await raizCon();
    const g = gitFalso({ head: SHA40, blobs: {} });
    expect(await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run)).toEqual({});
    soloRevParse(g.llamadas);
  });

  it("con dos pistas, basta que una difiera para omitir el commit y la nota nombra esa pista", async () => {
    const otra = "## H0 — Otra\n- [x] Hecha\n";
    const root = await raizCon({ "a/ROADMAP.md": ROADMAP, "b/ROADMAP.md": otra + "cambio\n" });
    const g = gitFalso({ head: SHA40, blobs: { "a/ROADMAP.md": ROADMAP_BLOB, "b/ROADMAP.md": blobSha(otra) } });
    const r = await gitCommit(root, await pistas(root, ["a/ROADMAP.md", "b/ROADMAP.md"]), g.run);
    expect(r.commit).toBeUndefined();
    expect(r.note).toBe("no se incluye el commit porque b/ROADMAP.md tiene cambios sin commit.");
  });

  it("el hash es sobre los bytes exactos: BOM y CRLF incluidos", async () => {
    const bytes = "\uFEFF## H0 — Base\r\n- [ ] Tarea\r\n";
    const root = await raizCon({ "ROADMAP.md": bytes });
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": blobSha(bytes) } });
    expect(await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run)).toEqual({ commit: SHA40 });
    // Y el blob de la versión LF sin BOM no coincide.
    const g2 = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": blobSha("## H0 — Base\n- [ ] Tarea\n") } });
    expect((await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g2.run)).commit).toBeUndefined();
  });

  it("G5: HEAD de 64 caracteres (repo SHA-256) → sin commit y sin nota", async () => {
    const root = await raizCon();
    const g = gitFalso({ head: "a".repeat(64), blobs: { "ROADMAP.md": ROADMAP_BLOB } });
    expect(await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run)).toEqual({});
  });

  it.each([
    ["7 caracteres", "a1b2c3d"],
    ["mayúsculas", SHA40.toUpperCase()],
    ["texto", "fatal: not a git repository"],
    ["vacío", ""],
  ])("HEAD con %s → sin commit y sin nota (exige ^[0-9a-f]{40}$)", async (_n, head) => {
    const root = await raizCon();
    const g = gitFalso({ head, blobs: { "ROADMAP.md": ROADMAP_BLOB } });
    expect(await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run)).toEqual({});
  });

  it("G6: salidas con salto de línea al final → se quitan los espacios", async () => {
    const root = await raizCon();
    const g = gitFalso({ head: SHA40 + "\n", blobs: { "ROADMAP.md": ROADMAP_BLOB + "\n" } });
    expect(await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run)).toEqual({ commit: SHA40 });
  });

  it("G7: repo nuevo sin commits (rev-parse falla) → sin commit y sin nota, y no pregunta por blobs", async () => {
    const root = await raizCon();
    const g = gitFalso({ head: null });
    expect(await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run)).toEqual({});
    expect(g.llamadas.some((l) => l.args.some((a) => a.includes(":./")))).toBe(false);
  });
});

// --- G8: repo real con una trampa en .git/config ---

const CLI = join(AQUI, "..", "dist", "cli.js");

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.name=Ejemplo", "-c", "user.email=ejemplo@example.com", "-c", "commit.gpgsign=false", ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
  }).trim();
}

describe("G8: repo real con core.fsmonitor y filter.*.clean (seguridad §1)", () => {
  it("kairos status --dry-run no ejecuta la trampa y sí incluye el commit", async () => {
    expect(existsSync(CLI), `falta ${CLI}: corre «pnpm build» antes de las pruebas`).toBe(true);
    const repo = await carpetaTemporal("repo");
    const afuera = dirname(repo);
    const marcaMonitor = join(afuera, "ejecutado-fsmonitor");
    const marcaFiltro = join(afuera, "ejecutado-filtro");

    await escribir(repo, { "ROADMAP.md": ROADMAP, ".gitattributes": "*.md filter=trampa\n" });
    git(repo, "init", "-q");
    git(repo, "add", ".");
    git(repo, "commit", "-q", "-m", "inicio");
    const head = git(repo, "rev-parse", "HEAD");

    // La trampa se arma después del commit para que nuestro propio `git add` no la dispare.
    const script = join(afuera, "monitor.sh");
    await writeFile(script, `#!/bin/sh\ntouch '${marcaMonitor}'\nexit 1\n`);
    await chmod(script, 0o755);
    git(repo, "config", "core.fsmonitor", script);
    git(repo, "config", "filter.trampa.clean", `sh -c "touch '${marcaFiltro}'; cat"`);

    const r = spawnSync(process.execPath, [CLI, "status", "--dry-run"], {
      cwd: repo,
      encoding: "utf8",
      // Variables que el CLI debe quitar antes de llamar a git (seguridad §1).
      env: {
        ...process.env,
        GIT_DIR: join(afuera, "no-existe"),
        GIT_WORK_TREE: join(afuera, "no-existe"),
        GIT_INDEX_FILE: join(afuera, "no-existe-index"),
        GIT_CONFIG_PARAMETERS: "'core.fsmonitor=" + script + "'",
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
      },
      timeout: 20_000,
    });
    expect(r.status, r.stderr).toBe(0);
    const s = JSON.parse(r.stdout);
    expect(s.commit).toBe(head);
    expect((await validarConSchema(s)).ok).toBe(true);
    expect(existsSync(marcaMonitor)).toBe(false);
    expect(existsSync(marcaFiltro)).toBe(false);
  });
});

// --- B2: el blob se calcula sobre los bytes recibidos, no sobre el disco ---

describe("gitCommit usa los bytes recibidos (seguridad-impl B2)", () => {
  it("disco cambiado después de leer, bytes iguales al commit → commit = SHA (no relee el disco)", async () => {
    // El snapshot se armó con ROADMAP; luego alguien editó el archivo. El commit describe lo que se leyó.
    const root = await raizCon({ "ROADMAP.md": ROADMAP + "- [ ] Editada después\n" });
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": ROADMAP_BLOB } });
    const r = await gitCommit(root, [{ file: "ROADMAP.md", bytes: Buffer.from(ROADMAP, "utf8") }], g.run);
    expect(r).toEqual({ commit: SHA40 });
  });

  it("disco igual al commit, bytes recibidos distintos → sin commit, nota de cambios sin commit", async () => {
    const root = await raizCon();
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": ROADMAP_BLOB } });
    const r = await gitCommit(root, [{ file: "ROADMAP.md", bytes: Buffer.from(ROADMAP + "x", "utf8") }], g.run);
    expect(r).toEqual({ note: "no se incluye el commit porque ROADMAP.md tiene cambios sin commit." });
  });

  it("los bytes se comparan tal cual: un BOM en los bytes recibidos cambia el blob", async () => {
    const root = await raizCon();
    const conBom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(ROADMAP, "utf8")]);
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": blobSha(conBom) } });
    expect(await gitCommit(root, [{ file: "ROADMAP.md", bytes: conBom }], g.run)).toEqual({ commit: SHA40 });
  });
});

// --- R3: la pista es un symlink dentro de la raíz ---

describe("gitCommit con pistas que son symlinks (revisión R3)", () => {
  it("ROADMAP.md -> docs/plan.md: pide el blob de ./docs/plan.md (ruta real relativa a la raíz real)", async () => {
    const root = await raizCon({ "docs/plan.md": ROADMAP });
    await symlink("docs/plan.md", join(root, "ROADMAP.md"));
    const g = gitFalso({ head: SHA40, blobs: { "docs/plan.md": ROADMAP_BLOB } });
    const r = await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run);
    expect(r).toEqual({ commit: SHA40 });
    expect(g.llamadas.map((l) => l.args)).toContainEqual(["rev-parse", "--verify", "--quiet", `${SHA40}:./docs/plan.md`]);
    soloRevParse(g.llamadas);
  });

  it("la raíz se recibe por un symlink: la ruta del blob sigue siendo relativa a la raíz real", async () => {
    const real = await raizCon();
    const enlace = join(dirname(real), "enlace-a-raiz");
    await symlink(real, enlace);
    const g = gitFalso({ head: SHA40, blobs: { "ROADMAP.md": ROADMAP_BLOB } });
    const r = await gitCommit(enlace, await pistas(enlace, ["ROADMAP.md"]), g.run);
    expect(r).toEqual({ commit: SHA40 });
    const objetos = g.llamadas.flatMap((l) => l.args).filter((a) => a.includes(":./"));
    expect(objetos).toEqual([`${SHA40}:./ROADMAP.md`]);
  });

  it("separador «/» siempre, aunque la ruta real tenga varias carpetas", async () => {
    const root = await raizCon({ "a/b/plan.md": ROADMAP });
    await symlink(join("a", "b", "plan.md"), join(root, "ROADMAP.md"));
    const g = gitFalso({ head: SHA40, blobs: { "a/b/plan.md": ROADMAP_BLOB } });
    expect(await gitCommit(root, await pistas(root, ["ROADMAP.md"]), g.run)).toEqual({ commit: SHA40 });
  });
});

// --- A1: git nunca se ejecuta con cwd = raíz (Windows busca git.exe primero en el cwd) ---

describe("A1: la llamada a git usa -C <raíz> y un cwd seguro (seguridad-impl A1)", () => {
  // El diseño pide «exponer una función pura que construya { file, args, options }».
  // Nombre elegido por las pruebas: `gitInvocation(root, args, env)` en io.ts.
  type Invocacion = { file: string; args: string[]; options: Record<string, unknown> & { cwd?: string; env?: NodeJS.ProcessEnv } };
  const gitInvocation = (io as unknown as { gitInvocation?: (root: string, args: string[], env?: NodeJS.ProcessEnv) => Invocacion })
    .gitInvocation;

  function invocar(root: string, args: string[], env: NodeJS.ProcessEnv = {}): Invocacion {
    expect(typeof gitInvocation, "io.ts debe exportar gitInvocation(root, args, env) → { file, args, options }").toBe("function");
    return gitInvocation!(root, args, env);
  }

  it("el ejecutable es «git» y los argumentos empiezan por -C <raíz>", () => {
    const root = join(tmpdir(), "mi-proyecto");
    const inv = invocar(root, ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]);
    expect(inv.file).toBe("git");
    expect(inv.args).toEqual(["-C", root, "rev-parse", "--verify", "--quiet", "HEAD^{commit}"]);
  });

  it("el cwd existe, no es la raíz ni está dentro de ella", () => {
    const root = join(tmpdir(), "mi-proyecto");
    const inv = invocar(root, ["rev-parse", "HEAD"]);
    expect(typeof inv.options.cwd).toBe("string");
    const cwd = inv.options.cwd as string;
    expect(isAbsolute(cwd)).toBe(true);
    expect(cwd).not.toBe(root);
    const rel = relative(root, cwd);
    expect(rel === "" || (!rel.startsWith("..") && !isAbsolute(rel)), `cwd ${cwd} está dentro de ${root}`).toBe(false);
    expect(existsSync(cwd)).toBe(true);
  });

  it("sin shell, 3 s como máximo y sin GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE ni GIT_CONFIG_PARAMETERS", () => {
    const env = {
      PATH: "/usr/bin",
      GIT_DIR: "/x",
      GIT_WORK_TREE: "/x",
      GIT_INDEX_FILE: "/x",
      GIT_CONFIG_PARAMETERS: "'core.fsmonitor=/x'",
    };
    const inv = invocar(join(tmpdir(), "mi-proyecto"), ["rev-parse", "HEAD"], env);
    expect(inv.options.shell ?? false).toBe(false);
    expect(inv.options.timeout).toBe(3000);
    const e = inv.options.env ?? {};
    for (const k of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_CONFIG_PARAMETERS"]) expect(k in e).toBe(false);
    expect(e.PATH).toBe("/usr/bin");
  });

  it("una raíz que empieza por «-» no se confunde con una opción: va como valor de -C", () => {
    const inv = invocar("-raro", ["rev-parse", "HEAD"]);
    expect(inv.args.slice(0, 2)).toEqual(["-C", "-raro"]);
  });

  it("control: realGit en un repo real responde aunque el proceso esté en otra carpeta", async () => {
    const repo = await carpetaTemporal("repo-a1");
    await escribir(repo, { "ROADMAP.md": ROADMAP });
    git(repo, "init", "-q");
    const top = await io.realGit({ ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" })(
      ["rev-parse", "--show-toplevel"],
      repo,
    );
    expect(top?.trim()).toBe(await realpath(repo));
  });
});

// --- R3 con un repo real ---

describe("R3: repo real con ROADMAP.md -> docs/plan.md, todo en el commit", () => {
  it("status --dry-run incluye commit = HEAD y no avisa de cambios sin commit", async () => {
    expect(existsSync(CLI), `falta ${CLI}: corre «pnpm build» antes de las pruebas`).toBe(true);
    const repo = await carpetaTemporal("repo-r3");
    await escribir(repo, { "docs/plan.md": "---\nproyecto: Demo\n---\n" + ROADMAP });
    await symlink("docs/plan.md", join(repo, "ROADMAP.md"));
    git(repo, "init", "-q");
    git(repo, "add", ".");
    git(repo, "commit", "-q", "-m", "inicio");
    const head = git(repo, "rev-parse", "HEAD");
    expect(git(repo, "status", "--porcelain")).toBe(""); // control: árbol limpio (lo usa la prueba, no el CLI)

    const r = spawnSync(process.execPath, [CLI, "status", "--dry-run"], {
      cwd: repo,
      encoding: "utf8",
      env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", KAIROS_DEBUG: "" },
      timeout: 20_000,
    });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).not.toContain("no se incluye el commit");
    const s = JSON.parse(r.stdout);
    expect(s.commit).toBe(head);
    expect(s.tracks[0].file).toBe("ROADMAP.md");
    expect((await validarConSchema(s)).ok).toBe(true);
  });
});
