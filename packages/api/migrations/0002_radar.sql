-- Radar de H2 (diseño h2-diseno.md §1.10). Opt-in por proyecto, corridas de CVE y noticias, presupuesto semanal.
ALTER TABLE projects ADD COLUMN radar_enabled    INTEGER NOT NULL DEFAULT 0;  -- D5 b: apagado por defecto
ALTER TABLE projects ADD COLUMN radar_enabled_at TEXT;
ALTER TABLE projects ADD COLUMN radar_deps       TEXT;    -- NULL con el radar apagado
ALTER TABLE projects ADD COLUMN radar_topics     TEXT;

CREATE TABLE IF NOT EXISTS radar_runs (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('cve','news')),
  week TEXT NOT NULL,                       -- semana ISO en UTC al empezar: 2026-W52
  started_at TEXT NOT NULL, finished_at TEXT,
  status TEXT NOT NULL CHECK (status IN ('running','ok','failed','stopped_budget','abandoned')),
  topics_queried INTEGER NOT NULL DEFAULT 0, topics_over_cap INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0,
  web_searches INTEGER NOT NULL DEFAULT 0, cost_usd_micros INTEGER NOT NULL DEFAULT 0,
  osv_queries INTEGER NOT NULL DEFAULT 0, stopped_by_cap INTEGER NOT NULL DEFAULT 0,
  error TEXT                                -- 500 caracteres o menos, sin secretos ni cuerpos de respuesta
) STRICT;
CREATE INDEX IF NOT EXISTS radar_runs_week ON radar_runs(kind, week);

CREATE TABLE IF NOT EXISTS radar_run_projects (
  run_id INTEGER NOT NULL REFERENCES radar_runs(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('ok','no_deps','inactive','off','over_cap','no_topics')),
  deps_json TEXT,                           -- copia de radar_deps al crear la corrida (solo 'ok' en cve)
  PRIMARY KEY (run_id, project_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS osv_vulns (
  id TEXT PRIMARY KEY, aliases TEXT NOT NULL, summary TEXT, severity TEXT,
  published TEXT, modified TEXT, fetched_at TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS radar_cve_hits (  -- por paquete; el reparto a proyectos se calcula al leer
  run_id INTEGER NOT NULL REFERENCES radar_runs(id) ON DELETE CASCADE,
  ecosystem TEXT NOT NULL, package TEXT NOT NULL, version TEXT NOT NULL,  -- '' = desconocida
  vuln_id TEXT NOT NULL,
  PRIMARY KEY (run_id, ecosystem, package, version, vuln_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS radar_budget (
  week TEXT PRIMARY KEY, cap_micros INTEGER NOT NULL,
  spent_micros INTEGER NOT NULL DEFAULT 0, reserved_micros INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE IF NOT EXISTS radar_reservations (
  id INTEGER PRIMARY KEY,
  run_id INTEGER NOT NULL REFERENCES radar_runs(id) ON DELETE CASCADE,
  week TEXT NOT NULL, amount INTEGER NOT NULL, created_at TEXT NOT NULL, settled_at TEXT
) STRICT;

CREATE TABLE IF NOT EXISTS radar_topic_usage ( -- B2: solo el hash, con cascada
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week TEXT NOT NULL,
  topic_hash TEXT NOT NULL,                 -- sha256 hex de topic_norm (§2.2)
  status TEXT NOT NULL CHECK (status IN ('queued','over_cap')),
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, week, topic_hash)
) STRICT, WITHOUT ROWID;
