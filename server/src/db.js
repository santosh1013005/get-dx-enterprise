import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'dx.db');

export const SCHEMA = `
CREATE TABLE teams (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  group_name TEXT NOT NULL,
  manager TEXT NOT NULL,
  headcount INTEGER NOT NULL,
  jira_project TEXT NOT NULL
);

CREATE TABLE repositories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  language TEXT NOT NULL
);

CREATE TABLE git_weekly (
  repo_id INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  commits INTEGER NOT NULL,
  prs_opened INTEGER NOT NULL,
  prs_merged INTEGER NOT NULL,
  lines_added INTEGER NOT NULL,
  lines_deleted INTEGER NOT NULL,
  large_prs INTEGER NOT NULL,
  unreviewed_prs INTEGER NOT NULL,
  review_comments INTEGER NOT NULL,
  reviews INTEGER NOT NULL,
  coding_hours REAL NOT NULL,
  pickup_hours REAL NOT NULL,
  review_hours REAL NOT NULL,
  deploy_hours REAL NOT NULL,
  PRIMARY KEY (repo_id, week_start)
);
CREATE INDEX idx_git_weekly_week ON git_weekly(week_start, team_id);

-- SonarQube project state at the end of each week (one row per repository). Ratings: 1 = A ... 5 = E.
CREATE TABLE sonar_weekly (
  repo_id INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  ncloc INTEGER NOT NULL,
  bugs INTEGER NOT NULL,
  vulnerabilities INTEGER NOT NULL,
  code_smells INTEGER NOT NULL,
  security_hotspots INTEGER NOT NULL,
  security_hotspots_reviewed INTEGER NOT NULL,
  coverage REAL NOT NULL,
  duplicated_lines_density REAL NOT NULL,
  sqale_index INTEGER NOT NULL,
  reliability_rating INTEGER NOT NULL,
  security_rating INTEGER NOT NULL,
  maintainability_rating INTEGER NOT NULL,
  quality_gate_passed INTEGER NOT NULL CHECK (quality_gate_passed IN (0, 1)),
  PRIMARY KEY (repo_id, week_start)
);
CREATE INDEX idx_sonar_weekly_week ON sonar_weekly(week_start, team_id);

-- BMC Helix ITSM incidents per service (repository) and week. Inflow is split by origin (user-raised vs monitoring alert)
-- and by severity (sev1 = critical ... sev4 = low); restore_hours_sevN is the total hours to resolve the sevN incidents resolved that week.
CREATE TABLE helix_weekly (
  repo_id INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  inflow_user INTEGER NOT NULL,
  inflow_alert INTEGER NOT NULL,
  inflow_sev1 INTEGER NOT NULL,
  inflow_sev2 INTEGER NOT NULL,
  inflow_sev3 INTEGER NOT NULL,
  inflow_sev4 INTEGER NOT NULL,
  resolved_user INTEGER NOT NULL,
  resolved_alert INTEGER NOT NULL,
  resolved_sev1 INTEGER NOT NULL,
  resolved_sev2 INTEGER NOT NULL,
  resolved_sev3 INTEGER NOT NULL,
  resolved_sev4 INTEGER NOT NULL,
  restore_hours_sev1 REAL NOT NULL,
  restore_hours_sev2 REAL NOT NULL,
  restore_hours_sev3 REAL NOT NULL,
  restore_hours_sev4 REAL NOT NULL,
  change_caused INTEGER NOT NULL,
  PRIMARY KEY (repo_id, week_start)
);
CREATE INDEX idx_helix_weekly_week ON helix_weekly(week_start, team_id);

-- Individual BMC Helix incidents (the rows behind helix_weekly), mirroring the Incident History report.
-- severity 1 = critical ... 4 = low; resolved_at is NULL while open; business_hours is submit-to-resolve time,
-- tech_hours is the time the assigned support supplier took to restore service.
CREATE TABLE helix_incidents (
  id INTEGER PRIMARY KEY,
  incident_number TEXT NOT NULL UNIQUE,
  repo_id INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  severity INTEGER NOT NULL CHECK (severity BETWEEN 1 AND 4),
  user_alert TEXT NOT NULL CHECK (user_alert IN ('User', 'Alert')),
  reported_source TEXT NOT NULL,
  assigned_group TEXT NOT NULL,
  supplier TEXT NOT NULL,
  category TEXT NOT NULL,
  business_unit TEXT NOT NULL,
  major INTEGER NOT NULL CHECK (major IN (0, 1)),
  change_caused INTEGER NOT NULL CHECK (change_caused IN (0, 1)),
  status TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  resolved_at TEXT,
  business_hours REAL,
  tech_hours REAL
);
CREATE INDEX idx_helix_incidents_submitted ON helix_incidents(submitted_at, team_id);
CREATE INDEX idx_helix_incidents_resolved ON helix_incidents(resolved_at, team_id);

-- Critical and high vulnerability findings from security tools per repository; fixed_on is NULL while the finding is open.
CREATE TABLE security_findings (
  id INTEGER PRIMARY KEY,
  repo_id INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  tool TEXT NOT NULL CHECK (tool IN ('snyk', 'semgrep', 'ghas')),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high')),
  opened_on TEXT NOT NULL,
  fixed_on TEXT,
  CHECK (fixed_on IS NULL OR fixed_on >= opened_on)
);
CREATE INDEX idx_security_findings_opened ON security_findings(opened_on, team_id);

CREATE TABLE jira_weekly (
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  issues_created INTEGER NOT NULL,
  issues_resolved INTEGER NOT NULL,
  stories_resolved INTEGER NOT NULL,
  tasks_resolved INTEGER NOT NULL,
  bugs_resolved INTEGER NOT NULL,
  bugs_created INTEGER NOT NULL,
  story_points_completed REAL NOT NULL,
  cycle_time_days REAL NOT NULL,
  lead_time_days REAL NOT NULL,
  wip INTEGER NOT NULL,
  blocked INTEGER NOT NULL,
  PRIMARY KEY (team_id, week_start)
);
CREATE INDEX idx_jira_weekly_week ON jira_weekly(week_start);

CREATE TABLE jira_sprints (
  id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  committed_points REAL NOT NULL,
  added_points REAL NOT NULL,
  completed_points REAL NOT NULL,
  carried_over_points REAL NOT NULL
);
CREATE INDEX idx_jira_sprints_start ON jira_sprints(start_date, team_id);

CREATE TABLE weekly_metrics (
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  engineers INTEGER NOT NULL,
  prs_merged INTEGER NOT NULL,
  deployments INTEGER NOT NULL,
  failed_deployments INTEGER NOT NULL,
  lead_time_hours REAL NOT NULL,
  recovery_time_hours REAL NOT NULL,
  new_capability_pct REAL NOT NULL,
  ai_active_users INTEGER NOT NULL,
  PRIMARY KEY (team_id, week_start)
);
CREATE INDEX idx_weekly_metrics_week ON weekly_metrics(week_start);

CREATE TABLE ai_usage (
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  tool TEXT NOT NULL,
  active_users INTEGER NOT NULL,
  accepted_suggestions INTEGER NOT NULL,
  time_saved_hours REAL NOT NULL,
  PRIMARY KEY (team_id, week_start, tool)
);
CREATE INDEX idx_ai_usage_week ON ai_usage(week_start);

CREATE TABLE drivers (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  p50 REAL NOT NULL,
  p75 REAL NOT NULL,
  p90 REAL NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE snapshots (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  closed_at TEXT NOT NULL,
  participation_rate REAL NOT NULL
);

CREATE TABLE snapshot_scores (
  snapshot_id INTEGER NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  driver_key TEXT NOT NULL REFERENCES drivers(key),
  score REAL NOT NULL,
  PRIMARY KEY (snapshot_id, team_id, driver_key)
);

CREATE TABLE comments (
  id INTEGER PRIMARY KEY,
  snapshot_id INTEGER NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  driver_key TEXT NOT NULL REFERENCES drivers(key),
  sentiment TEXT NOT NULL CHECK (sentiment IN ('positive', 'negative')),
  body TEXT NOT NULL
);
CREATE INDEX idx_comments_snapshot ON comments(snapshot_id, driver_key);

CREATE TABLE data_source (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  kind TEXT NOT NULL CHECK (kind IN ('sample', 'devlake')),
  synced_at TEXT,
  details TEXT
);
`;

export const TABLES = [
  'data_source',
  'comments',
  'snapshot_scores',
  'snapshots',
  'drivers',
  'ai_usage',
  'git_weekly',
  'sonar_weekly',
  'helix_incidents',
  'helix_weekly',
  'security_findings',
  'repositories',
  'jira_weekly',
  'jira_sprints',
  'weekly_metrics',
  'teams',
];

/**
 * Auth tables live outside SCHEMA/TABLES so that re-seeding sample data never drops users or sessions.
 * users.team_id is intentionally not a foreign key because seeding drops and recreates `teams`.
 */
export const AUTH_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'org_viewer', 'team_viewer')),
  team_id INTEGER,
  disabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_login_at TEXT,
  CHECK ((role = 'team_viewer') = (team_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`;

/** Drops and recreates every data table (auth tables are untouched). */
export function resetSchema(db) {
  db.exec('PRAGMA foreign_keys = OFF;');
  for (const t of TABLES) db.exec(`DROP TABLE IF EXISTS ${t};`);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
}

export function ensureAuthSchema(db) {
  db.exec(AUTH_SCHEMA);
}

export function openDb(file = DB_PATH) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  return db;
}

/** Columns added after the initial schema; databases missing any of them are re-seeded. */
const REQUIRED_COLUMNS = { git_weekly: ['reviews'] };

/** True only when every current table (and required column) exists, so older databases are re-seeded after schema changes. */
export function isSeeded(db) {
  const existing = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
  if (!TABLES.every((t) => existing.has(t))) return false;
  const columnsOk = Object.entries(REQUIRED_COLUMNS).every(([table, cols]) => {
    const have = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
    return cols.every((c) => have.has(c));
  });
  if (!columnsOk) return false;
  // Sample data must include Sonar, Helix and security tool data for its repositories; DevLake data may legitimately have none.
  const sample = db.prepare("SELECT 1 FROM data_source WHERE kind = 'sample'").get();
  const hasRepos = db.prepare('SELECT 1 FROM repositories LIMIT 1').get();
  const has = (table) => db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get();
  return !(sample && hasRepos && !['sonar_weekly', 'helix_weekly', 'helix_incidents', 'security_findings'].every(has));
}
