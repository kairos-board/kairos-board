// Frase del día (h1-web-frase.md F2, F6): una por día local, determinista.
export interface Frase {
  texto: string;
  autor: string | null;
}

/** indice = días desde epoch de `hoy` (AAAA-MM-DD) mod N. */
export function fraseDelDia(hoy: string, frases: readonly Frase[]): Frase {
  const dias = Math.floor(Date.parse(`${hoy}T00:00:00Z`) / 86_400_000);
  const n = frases.length;
  if (!Number.isFinite(dias)) return frases[0]!;
  return frases[((dias % n) + n) % n]!;
}
