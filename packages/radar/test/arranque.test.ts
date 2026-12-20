// Regresión: node --experimental-strip-types debe poder cargar el punto de entrada (sin enums ni parameter properties).
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, it } from "vitest";
import { API_BASE, clave, correr, cveDe, finishDe, vulnSimple } from "./ayuda.js";

it("main.ts arranca con strip-types y sale con 1 sin RADAR_SECRET", () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", join(import.meta.dirname, "..", "src", "main.ts")], {
    env: { PATH: process.env["PATH"] ?? "" },
    encoding: "utf8",
  });
  expect(r.stderr).not.toMatch(/SyntaxError|ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX/);
  expect(r.status).toBe(1);
});

const P = { ecosystem: "npm" as const, name: "left-pad", version: "1.3.0" };

it("más de 500 ids: finish avisa del truncado", async () => {
  const ids = Array.from({ length: 510 }, (_, i) => `GHSA-trunc-${String(i).padStart(4, "0")}-x`);
  const r = await correr({ paquetes: [P], vulnsPorPaquete: { [clave(P)]: ids }, detalle: Object.fromEntries(ids.map((id) => [id, vulnSimple(id)])) });
  expect(finishDe(r.llamadas)[0]!.body.error).toBe("truncated_ids 10");
});

it("severidad CVSS de respaldo y caracteres bidi extra descartados", async () => {
  const a = "GHSA-cvss-0000-0000", b = "GHSA-bidi-0000-0000";
  const r = await correr({
    paquetes: [P],
    vulnsPorPaquete: { [clave(P)]: [a, b] },
    detalle: {
      [a]: { ...vulnSimple(a), database_specific: {}, severity: [{ type: "CVSS_V3", score: "CVSS:3.1/AV:N/AC:L" }] } as any,
      [b]: vulnSimple(b, { summary: "hola\u200Fmundo" }),
    },
  });
  const vulns = cveDe(r.llamadas)[0]!.body.vulns as any[];
  expect(vulns.find((v) => v.id === a).severity).toBe("CVSS:3.1/AV:N/AC:L");
  expect(vulns.find((v) => v.id === b).summary).toBeNull();
  void API_BASE;
});
