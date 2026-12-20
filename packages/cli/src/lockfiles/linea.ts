// Textos de la línea informativa del radar en stderr (diseño h2 §1.5 y §9). Puro.
import type { Dependency } from "./comun.js";

export const NO_ENCONTRADO =
  "Dependencias para el radar: no se encontró pnpm-lock.yaml, package-lock.json, poetry.lock ni requirements.txt en la raíz; no se envía ninguna.";
export const AVISO_TAMANO = "el snapshot con dependencias supera 128 KiB; se envía sin ellas.";
export const RADAR_APAGADO = " El radar de este proyecto está apagado: el servidor no las guardó.";

/** «A», «A y B», «A, B y C». */
export function unir(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1] as string}`;
}

export function lineaDependencias(i: { deps: Dependency[]; skipped: number; sources: string[]; truncatedFrom?: number }): string {
  const npm = i.deps.filter((d) => d.ecosystem === "npm").length;
  const pypi = i.deps.length - npm;
  const partes = [npm > 0 ? `npm ${npm}` : null, pypi > 0 ? `PyPI ${pypi}` : null].filter((p) => p !== null);
  let l = `Dependencias para el radar: ${i.deps.length} (${partes.join(", ")}), leídas de ${unir(i.sources)}. Desactívalo con "radar": {"deps": false} en kairos.json.`;
  if (i.skipped === 1) l += " Se omitió 1 local, de git o sin versión válida.";
  else if (i.skipped > 1) l += ` Se omitieron ${i.skipped} locales, de git o sin versión válida.`;
  if (i.truncatedFrom !== undefined) l += ` Se enviarán ${i.deps.length} de ${i.truncatedFrom} (primero las de producción).`;
  return l;
}
