// Variables y bindings de la API (diseño h1-api.md §1.3).
export interface Env {
  DB: D1Database;
  APP_ORIGIN: string;
  ENVIRONMENT: "production" | "preview" | "dev";
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  ALLOWED_GITHUB_IDS: string;
  // Radar H2 (h2-diseno.md §1.9, §2.3). Sin RADAR_SECRET las rutas /internal/* no existen (404).
  RADAR_SECRET?: string;
  RADAR_SECRET_NEXT?: string;
  /** JSON {"input_per_mtok","output_per_mtok","search"} en micro-USD enteros. Falta o inválido: 503 en reserve. */
  RADAR_PRICES?: string;
  RADAR_WEEKLY_CAP_MICROS?: string;
  RADAR_TOPICS_PER_USER_WEEK?: string;
}

const ENTORNOS: readonly string[] = ["production", "preview", "dev"];

/** H1-4: ENVIRONMENT falla cerrado; un valor fuera de la lista es un error de configuración. */
export function isKnownEnvironment(value: unknown): value is Env["ENVIRONMENT"] {
  return typeof value === "string" && ENTORNOS.includes(value);
}
