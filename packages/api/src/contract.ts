// Tipos de las respuestas JSON de /api/v1 (h1-api.md §4; h1-web.md §2.1).
// Solo tipos y sin imports: lo usa también packages/web, que compila con la librería DOM
// y no debe arrastrar D1Database ni los tipos de Workers.

export type ErrorCode =
  | "invalid_json"
  | "invalid_encoding"
  | "invalid_body"
  | "invalid_name"
  | "invalid_snapshot"
  | "unsupported_schema"
  | "unsupported_media_type"
  | "unsupported_encoding"
  | "payload_too_large"
  | "unauthorized"
  | "no_session"
  | "bad_origin"
  | "project_mismatch"
  | "not_found"
  | "method_not_allowed"
  | "duplicate_name"
  | "project_limit"
  | "rate_limited"
  | "run_exists"
  | "run_running"
  | "run_closed"
  | "no_matching_packages"
  | "budget_exhausted"
  | "prices_unavailable"
  | "already_settled"
  | "internal";

export interface ErrorDetail {
  path: string;
  message: string;
}

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string; details?: ErrorDetail[] };
}

/** Valor de `?login_error=` con el que el callback de OAuth redirige a la web. */
export type LoginErrorCode = "github_denied" | "state_mismatch" | "github_error" | "not_invited";

export interface UserDto {
  login: string;
  avatar_url: string | null;
}

/** `S` = tipo del snapshot. La API no lo interpreta; la web lo instancia con `Snapshot` de @kairos-board/roadmap. */
export interface ProjectDto<S = unknown> {
  id: string;
  name: string;
  created_at: string;
  token_hint: string;
  token_created_at: string;
  latest_received_at: string | null;
  last_seen_at: string | null;
  /** Radar de dependencias y temas: apagado por defecto (h2-diseno.md §2.1). */
  radar_enabled?: boolean;
  snapshot: S | null;
}

/** GET /v1/board */
export interface BoardResponse<S = unknown> {
  user: UserDto;
  server_time: string;
  projects: ProjectDto<S>[];
}

/** POST /v1/projects (201). El token se muestra solo aquí. */
export interface CreateProjectResponse<S = unknown> {
  project: ProjectDto<S>;
  token: string;
  setup: { server: string; project_id: string };
}

/** PATCH /v1/projects/{id} */
export interface RenameProjectResponse<S = unknown> {
  project: ProjectDto<S>;
}

/** POST /v1/projects/{id}/token. El token se muestra solo aquí. */
export interface RotateTokenResponse {
  token: string;
  token_hint: string;
  token_created_at: string;
}

export interface HistoryDay {
  day: string;
  percent: number | null;
  weight_done: number;
  weight_total: number;
}

/** GET /v1/projects/{id}/history */
export interface HistoryResponse {
  project_id: string;
  days: HistoryDay[];
}
