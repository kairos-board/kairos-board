// Armado del board y del objeto proyecto por concatenación (diseño h1-api.md §4.3 y §4.4).
// latest_body ya es JSON validado al recibirlo: se inserta tal cual, sin JSON.parse ni stringify.
import type { ProjectRow, SessionUser } from "./db.js";

export function renderProject(p: ProjectRow): string {
  const cabeza = JSON.stringify({
    id: p.id,
    name: p.name,
    created_at: p.created_at,
    token_hint: p.token_hint,
    token_created_at: p.token_created_at,
    radar_enabled: p.radar_enabled === 1,
    latest_received_at: p.latest_received_at,
    last_seen_at: p.last_seen_at,
  });
  return `${cabeza.slice(0, -1)},"snapshot":${p.latest_body ?? "null"}}`;
}

export function renderBoard(user: SessionUser, projects: ProjectRow[], serverTime: string): string {
  const cabeza = JSON.stringify({ user: { login: user.login, avatar_url: user.avatar_url }, server_time: serverTime });
  return `${cabeza.slice(0, -1)},"projects":[${projects.map(renderProject).join(",")}]}`;
}
