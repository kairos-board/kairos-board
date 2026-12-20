// Utilidades de red compartidas: espera, lectura con tope de tamaño y errores sin datos sensibles.

export class RadarError extends Error {
  readonly code: string;
  readonly status: number | undefined;
  constructor(code: string, status?: number) {
    super(code);
    this.code = code;
    this.status = status; // el mensaje es un código corto: nunca cuerpos, URLs ni cabeceras
  }
}

export const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Lee el cuerpo como texto con un tope de bytes; lanza si lo supera. */
export async function leerTexto(res: Response, maxBytes: number): Promise<string> {
  const declarado = Number(res.headers.get("content-length"));
  if (Number.isFinite(declarado) && declarado > maxBytes) throw new RadarError("response_too_large");
  if (!res.body) return "";
  const lector = res.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await lector.cancel().catch(() => undefined);
      throw new RadarError("response_too_large");
    }
    partes.push(value);
  }
  return Buffer.concat(partes).toString("utf8");
}
