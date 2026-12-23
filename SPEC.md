# DX Enterprise – Specification

> **Living document.** This spec must be updated in the same change as any code that alters behaviour, API contracts, the data model, metric formulas, routes or tooling. See [§12 Maintaining this spec](#12-maintaining-this-spec) and the [Change log](#change-log).

| Field        | Value                                    |
| ------------ | ---------------------------------------- |
| Product      | DX Enterprise – Developer Productivity Platform |
| Version      | 1.0.0 (`package.json`)                   |
| Status       | Draft – sample data only                 |
| Last updated | 2026-12-23 (Security tools) |

---

## 1. Purpose and scope

DX Enterprise is a full-stack engineering intelligence app modelled on the [DX](https://getdx.com) organisation dashboard. It measures developer productivity and experience using:

- **DX Core 4** – Speed, Effectiveness, Quality, Impact
- **DORA** – deployment frequency, lead time, change failure rate, recovery time
- **DXI** – Developer Experience Index from quarterly survey snapshots (14 drivers + 3 outcomes)
- **AI impact** – adoption, active users per tool, time saved
- **Git metrics** – PR cycle time stages, PR size, review health, code activity
- **Jira metrics** – issue flow, cycle/lead time, velocity, sprint predictability

**In scope:** read-only dashboards over a local SQLite database populated either with deterministic sample data (§8) or by a sync job from [Apache DevLake](https://devlake.apache.org) (§8a), which collects GitHub/GitLab, CI/CD and Jira data. Downloadable PDF reports (full, per section or per metric) are generated in the browser (§4.4). Built-in email/password authentication, role-based authorization and admin user management (§4.3) are implemented but **disabled by default**; set `AUTH_ENABLED=true` to turn them on.

**Out of scope (current):** single sign-on (OIDC/SAML), ingestion of survey (DXI) and AI-tool usage data, scheduled/incremental sync (the DevLake sync is a manual full rebuild), write APIs for metric data, multi-tenancy.

## 2. Architecture

```
Browser (React SPA, :5173 dev)
   │  fetch /api/*  (Vite proxy in dev)
   ▼
Express 5 API (:4000)  ──► service.js (aggregation + metric formulas)
   │                              │
   │ serves client/dist in prod   ▼
   ▼                        SQLite (node:sqlite) server/data/dx.db
                                  ▲
   npm run sync:devlake ──────────┘  reads Apache DevLake MySQL (domain layer), rebuilds data tables
```

| Layer    | Tech                                                                | Location          |
| -------- | ------------------------------------------------------------------- | ----------------- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, React Router, jsPDF | `client/`         |
| Backend  | Node.js ≥ 22.13, Express 5                                          | `server/src/`     |
| Database | SQLite via built-in `node:sqlite` (WAL mode, FKs on)                | `server/data/dx.db` |
| Tests    | `node:test` integration tests against in-memory DB                  | `server/test/`    |

Key modules:

| File                     | Responsibility                                                            |
| ------------------------ | ------------------------------------------------------------------------- |
| `server/src/index.js`    | `createApp(db, { authEnabled = AUTH_ENABLED === 'true', ...authOptions })` – security headers, routes, optional auth wiring, team scoping, static hosting, error handler; on start auto-seeds if any table is missing and, when auth is enabled, bootstraps the first admin |
| `server/src/auth.js`     | `createAuth(db)` – password hashing, sessions, login rate limiting, same-origin check, `requireAuth`/`requireRole`, `/api/auth/*` and `/api/users/*` routers; `createUser()`, `ensureBootstrapAdmin()` |
| `server/src/db.js`       | `SCHEMA`, `TABLES`, `AUTH_SCHEMA`, `ensureAuthSchema()`, `openDb()`, `isSeeded()`, `resetSchema()` |
| `server/src/service.js`  | `createService(db)` – all aggregations and metric formulas                |
| `server/src/seed.js`     | Deterministic sample data generator (`seed(db, { weeks, now, seedValue })`); exports `insertDrivers()`, `lastCompleteWeekStart()` |
| `server/src/seed-cli.js` | `npm run seed` entry point; prints row counts                             |
| `server/src/devlake/source.js` | `readDevLake(url, { since, projects })` – read-only MySQL queries against the DevLake domain layer; detects optional tables/columns |
| `server/src/devlake/transform.js` | Pure `transform(raw, { weekList, now, teamConfig })` mapping DevLake rows to this app's tables (§8a) |
| `server/src/devlake/load.js` | `loadDevLake(db, data, { syncedAt, details })` – rebuilds all data tables in one transaction |
| `server/src/sync-devlake-cli.js` | `npm run sync:devlake` entry point |
| `devlake/docker-compose.yml`, `devlake/env.example` | Local DevLake v1.0.3 stack (MySQL, DevLake, config-ui, Grafana) |
| `client/src/lib/api.ts`  | Typed API response models, `apiGet`/`apiSend`, fetch hook; broadcasts `dx:unauthorized` on 401 |
| `client/src/lib/auth.tsx` | `AuthProvider` / `useAuth` – current user, login, logout, role labels  |
| `client/src/lib/metrics.ts` | Metric display definitions (label, unit, polarity, help), Core 4 layout, heat/benchmark colouring |
| `client/src/lib/filters.ts` | URL-synced `weeks` / `team` filters                                    |
| `client/src/lib/format.ts`  | Value formatters by `Kind`                                             |
| `client/src/lib/report.ts`  | Report data model, `SECTIONS` registry and `buildReport({ sections, metricKey?, weeks, team, meta })` – fetches the existing API endpoints and normalises each metric (value, previous, tier, series, per-team values, benchmarks) |
| `client/src/lib/reportPdf.ts` | `createReportPdf(report)` – draws the PDF with jsPDF (lazy-loaded): cover summary, KPI boxes, trend and team charts; `reportFileName()` |
| `client/src/lib/reportCsv.ts` | `createReportCsv(report)` / `downloadCsv()` – flat CSV export of the same report data (§4.4 FR-R8) |
| `client/src/pages/ReportsPage.tsx` | `/reports` UI – full, section and per-metric downloads |

## 3. Configuration and commands

| Env var          | Default                 | Purpose          |
| ---------------- | ----------------------- | ---------------- |
| `PORT`           | `4000`                  | API port         |
| `DB_PATH`        | `server/data/dx.db`     | SQLite file path (`:memory:` supported) |
| `AUTH_ENABLED`   | `false`                 | `true` enables sign-in, roles and user management (§4.3). Any other value leaves the app open with read-only access to all teams |
| `ADMIN_EMAIL`    | `admin@dx.local`        | Email of the bootstrap admin (auth enabled, no users exist) |
| `ADMIN_PASSWORD` | generated               | Bootstrap admin password (≥ 12 chars). If unset, a random password is generated and printed once to the server log |
| `NODE_ENV`       | –                       | `production` adds `Secure` to the session cookie (serve over HTTPS) |
| `TRUST_PROXY`    | unset                   | Express `trust proxy` (hop count or address list) so rate limiting sees real client IPs behind a load balancer |
| `DEVLAKE_DB_URL` | – (required for sync)   | DevLake MySQL URL, e.g. `mysql://merico:merico@localhost:3306/lake` |
| `DEVLAKE_PROJECTS` | all projects          | Comma-separated DevLake project names to sync |
| `DEVLAKE_TEAMS_FILE` | `server/devlake-teams.json` | Optional per-project overrides `{ name, group, manager, headcount, jiraProject }` (see `server/devlake-teams.example.json`) |
| `SYNC_WEEKS`     | `52`                    | Number of complete weeks to sync |

| Command               | Effect                                                     |
| --------------------- | ---------------------------------------------------------- |
| `npm run install:all` | Install root, server and client dependencies              |
| `npm run seed`        | Drop and recreate all sample-data tables with 52 weeks of data (users and sessions are kept) |
| `npm run dev`         | API on :4000 + Vite UI on :5173 (`concurrently`)           |
| `npm run build`       | Build client to `client/dist`                              |
| `npm start`           | Serve API and built SPA on :4000                           |
| `npm test`            | Run server integration tests                               |
| `npm run devlake:up` / `devlake:down` | Start/stop the local DevLake stack (needs `devlake/.env`); config-ui :4100, Grafana :3002, API :8080, MySQL :3306 (all bound to 127.0.0.1) |
| `npm run sync:devlake` | Replace all data tables with data from DevLake (§8a); restart the server afterwards. `npm run seed` reverts to sample data |

## 4. Functional requirements

### 4.1 Global filters
- **FR-1** Time range `weeks` ∈ {4, 12, 26}; any other value falls back to **12**.
- **FR-2** Team filter `team` = team id, or omitted / `''` / `all` for the whole organisation. An unknown team id returns **400 `{ error: 'Unknown team' }`** for admin/org_viewer. For team_viewer the team is always pinned (see §4.3).
- **FR-3** Filters are stored in the URL query string (shareable links) and applied to every dashboard. For team_viewer the team selector is replaced by a fixed team label, and a `team` param for another team is removed from the URL.
- **FR-4** Every metric is returned for the **current window** (last *n* weeks of data) and the **previous window** (the *n* weeks before it) to show period-over-period deltas.

### 4.2 Pages and routes

| Route              | Page                | Requirements |
| ------------------ | ------------------- | ------------ |
| `/` , `/dashboard` | redirect            | Redirect to `/dashboard/org` |
| `/dashboard/org`   | Organization        | Core 4 cards with deltas + sparklines; throughput trend; DXI trend vs P50/P75/P90; sortable team comparison heatmap; top 5 improvement opportunities (largest gap below P75) |
| `/dashboard/dora`  | DORA metrics        | 4 DORA metrics with Elite/High/Medium/Low tiers, weekly series, per-team tier table |
| `/dashboard/dxi`   | Developer experience | Snapshot selector; DXI vs benchmarks; 14 drivers grouped by Flow state / Feedback loops / Cognitive load; outcome scores; benchmark bars; comments per driver; ROI estimate; team × driver heatmap |
| `/dashboard/ai`    | AI impact           | Adoption, weekly active users by tool, time saved, hours/user/week, tool summary, adoption-vs-throughput scatter |
| `/dashboard/git`   | Git metrics         | PR cycle time split into coding/pickup/review/deploy; PR size; throughput; PR throughput; reviews per PR; review depth; weekly activity; team and repository tables |
| `/dashboard/jira`  | Jira metrics        | Issues resolved; cycle/lead time; velocity; say/do; sprint volatility; carry-over; WIP; blocked; bug ratio; created-vs-resolved flow; work mix; sprint predictability; per-project team table |
| `/teams`           | Teams               | Team cards |
| `/dashboard/sonar` | Sonar metrics       | Quality gate pass rate; coverage; duplications; bugs; vulnerabilities; code smells; hotspots; technical debt; reliability/security/maintainability ratings; issue and coverage trends; team heatmap; per-project table |
| `/dashboard/helix` | Helix metrics       | BMC Helix incidents: inflow (user/alert), resolved, severity mix, resolution rate, change caused failures, MTTR per severity; open backlog, major incidents, business vs tech MTTR; current vs last month inflow; inflow vs resolved vs backlog and severity charts; inflow/resolved by reported source and assigned group; resolved by severity and by source (business/tech MTTR); supplier, business unit and category tables (as in the M&S Incident History report); monthly-by-team table (as in the Engineering Office holistic trend report); team heatmap; per-service table; filterable incident summary |
| `/dashboard/security` | Security tools   | Snyk, Semgrep and GHAS critical/high findings: open counts, SLA compliance, breaches, backlog, mean time to fix; per-tool cards; open-findings trend by tool; Vulnerability SLA table by team (all tools or one tool, as in the Engineering Office holistic trend report); per-repository table |
| `/teams/:id`       | Team detail         | Core 4, DXI, Git, Jira, Sonar, Helix and Security tools highlights, strengths and opportunities |
| `/reports`         | Reports             | Download PDF or CSV reports for the current team and time range (§4.4) |
| `/account`         | Account             | Profile (name, email, role, team) and change password |
| `/admin/users`     | Users (admin only)  | Add user; change role/team; enable/disable; reset password; delete. Own account cannot change role, be disabled or be deleted. Route is not registered for non-admins (falls through to 404) |
| `*`                | Not found           | 404 page |

When auth is enabled and there is no valid session, every route renders the **Sign in** page in place (the URL is kept, so the user lands on the requested page after signing in). When auth is disabled there is no sign-in page; `/account` and `/admin/users` are not registered, and the sidebar footer shows "Guest" / "Sign-in disabled" without Account/Sign out controls.

Navigation sections: **Dashboards** (Org, DORA, DXI, AI), **Data sources** (Git, Jira, Sonar, Helix, Security tools), **Organization** (Teams), **Reports** (Reports), **Administration** (Users – admin only). The sidebar footer shows the signed-in user and role, an Account link and a Sign out button.

The top bar shows a data-source badge from `/api/meta` `source` (**Sample data** or **DevLake**, with the last sync time as a tooltip) next to "Data through". The team selector is shown on dashboards and on `/reports`.

### 4.4 Reports

- **FR-R1** `/reports` offers three downloads, each as PDF or CSV and all using the current `weeks` and `team` filters:
  - **Full report** – any combination of sections (Core 4, DORA, DXI, AI, Git, Jira, Sonar, Helix, Security tools), selected with checkboxes; disabled when none are selected.
  - **Section report** – one section.
  - **Metric report** – a single metric.
- **FR-R2** The report is built client-side from the existing data endpoints (`/overview`, `/teams`, `/dora`, `/dxi`, `/ai`, `/git`, `/jira`, `/sonar`, `/helix`, `/security`); no new API. `/teams` has no team filter, so team rows are filtered in the client.
- **FR-R3** Page 1 is a cover with scope, time range (DXI: latest snapshot vs previous), data source, generation time and a summary table per section: metric, current, previous, change, tier/level.
- **FR-R4** Each metric block shows a description and KPI boxes (current, previous, change coloured by polarity, tier/benchmark or target direction). It also shows a trend chart when the series has ≥ 2 values (weekly, per sprint, or per DXI snapshot). When the report covers more than one team, a team bar chart is added: sorted best first, with Overall line, DORA tier colours and DXI P50/P75/P90 lines.
- **FR-R5** A section without data shows a note instead of failing (e.g. DXI after a DevLake sync → `/dxi` 404).
- **FR-R6** Pages after the first carry a running header; every page has a footer with data source and "Page x of n". File name: `dx-<full|section|metric>-<team-slug|all-teams>-<weeks>w-<YYYY-MM-DD>.pdf`.
- **FR-R7** Only Latin-1 text is written (standard PDF fonts); other characters are replaced, and missing values print as `n/a`.
- **FR-R8** CSV downloads (`reportCsv.ts`) contain the same data as the PDF in one flat UTF-8 table (with BOM for Excel), one row per item. Columns: Scope, Time range, Section, Period, Metric, Row type (`Summary`, trend series title, `Team`, `Benchmark`, `Note`), Label, Value, Previous, Change (numeric current − previous), Status (tier/benchmark level and Improved/Declined/No change), Unit. Values are raw numbers (≤ 4 decimals) and missing values are empty; text cells starting with `= + - @` are prefixed with `'` to prevent formula injection. File name as FR-R6 with `.csv`.
### 4.3 Authentication and authorization

- **FR-4a** Authentication is controlled by `AUTH_ENABLED` (default **off**). `GET /api/auth/config` (always public) returns `{ enabled }` and the client uses it to decide whether to show the sign-in page.
  - **Off:** every request is treated as a read-only guest with `org_viewer` access (all teams). `/api/auth/*` (except `config`) and `/api/users/*` return 404; no bootstrap admin is created and the `users`/`sessions` tables are not created. Existing tables are left untouched.
  - **On:** FR-5 – FR-12 below apply.

- **FR-5** Users sign in with email (case-insensitive) and password. Passwords are 12–256 characters.
- **FR-6** A successful login creates a server-side session (8 h absolute lifetime) and sets the `dx_session` cookie: `HttpOnly; SameSite=Strict; Path=/; Max-Age=28800` (+ `Secure` in production). Only a SHA-256 hash of the token is stored.
- **FR-7** Every `/api/*` endpoint except `/api/health`, `/api/auth/config` and `/api/auth/login` requires a valid session; otherwise **401 `{ error: 'Authentication required' }`**. Disabled users' sessions are rejected.
- **FR-8** Failed logins return a generic **401 `Invalid email or password`** (unknown and wrong-password cases are indistinguishable, including timing via a dummy hash). After 5 failures for an account, or 50 from an IP, within 15 min, login returns **429** with `Retry-After`.
- **FR-9** Roles:

| Role | Data access | User management |
| --- | --- | --- |
| `admin` | All teams and org-wide views | Yes |
| `org_viewer` | All teams and org-wide views | No (403) |
| `team_viewer` | Only their assigned team (`teamId` required) | No (403) |

- **FR-10** team_viewer scoping: requests without `team` are scoped to the user's team; `team` = another or unknown id → **403**; `/api/meta` lists only their team/group; `/api/teams` returns only their team; `/api/teams/:id` for another team → **403**. Org-wide aggregates are never returned to team_viewers.
- **FR-11** Changing a user's role, team, disabled flag or password revokes that user's sessions (for self-changes, other sessions only). Changing your own password revokes your other sessions.
- **FR-12** On first start with an empty `users` table, an admin is created from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (or a generated password printed once).

## 5. API specification

All endpoints are prefixed with `/api` and return JSON. Unknown `/api/*` paths return **404 `{ error: 'Not found' }`** (or 401 if unauthenticated); malformed/oversized (> 10 kB) JSON bodies return **400 `{ error: 'Invalid request body' }`**; unhandled errors return **500 `{ error: 'Internal server error' }`**. All `/api` responses send `Cache-Control: no-store`. Data endpoints below require a session (**401** otherwise) and apply role scoping (§4.3; team_viewer gets **403** for other teams).

### 5.1 Auth and user management

Only `GET /auth/config` exists when auth is disabled; the rest return 404.

| Endpoint | Auth | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET /auth/config` | public | – | 200 `{ enabled: boolean }` | – |
| `POST /auth/login` | public | `{ email, password }` | 200 `{ user }` + `Set-Cookie` | 400 missing fields, 401 invalid credentials, 429 rate limited |
| `POST /auth/logout` | any | – | 204, cookie cleared | – |
| `GET /auth/me` | session | – | 200 `{ user }` | 401 |
| `POST /auth/password` | session | `{ currentPassword, newPassword }` | 204 | 400 wrong current / weak new |
| `GET /users` | admin | – | 200 `User[]` (sorted by email) | 401, 403 |
| `POST /users` | admin | `{ email, name?, password, role, teamId? }` | 201 `User` | 400 validation, 409 duplicate email |
| `PATCH /users/:id` | admin | any of `{ name, role, teamId, disabled, password }` | 200 `User` | 400 validation / self role-change / self-disable, 404 |
| `DELETE /users/:id` | admin | – | 204 | 400 self-delete, 404 |

**User** = `{ id, email, name, role, teamId, disabled, createdAt, lastLoginAt }`. Password hashes are never returned.

State-changing requests (`POST`/`PATCH`/`DELETE`) with `Sec-Fetch-Site: cross-site` or an `Origin` whose host differs from `Host` are rejected with **403 `Cross-site request blocked`**.

### 5.2 Data endpoints (all `GET`)

A **MetricValue** is `{ value: number|null, previous: number|null, series?: { week, value }[], tier?: DoraTier|null }`.
A **period** is `{ weeks, start, end }` (ISO week-start dates, Mondays).

| Endpoint | Params | Success | Errors | Response (top-level keys) |
| --- | --- | --- | --- | --- |
| `/health` (public) | – | 200 | – | `{ status: 'ok' }` |
| `/meta` | – | 200 | – | `teams[]`, `groups[]`, `snapshots[]`, `drivers[]`, `weeks { first, last, count }`, `source { kind: 'sample'\|'devlake', syncedAt }` (team_viewer: own team/group only) |
| `/overview` | `weeks`, `team` | 200 | 400 | `period`, `snapshot`, `metrics` (Core 4 MetricValues), `throughput[]`, `dxiTrend[]`, `opportunities[]` (≤ 5) |
| `/dora` | `weeks`, `team` | 200 | 400 | `period`, `metrics` (`deploymentFrequency`, `leadTimeHours`, `changeFailureRate`, `recoveryHours` with `tier` + `series`), `teams[] { values, tiers }` |
| `/ai` | `weeks`, `team` | 200 | 400 | `period`, `tools[]`, `metrics` (`adoption`, `weeklyActiveUsers`, `timeSavedHours`, `hoursPerUserPerWeek`), `usageByWeek[]`, `toolSummary[]`, `teams[]` |
| `/git` | `weeks`, `team` | 200 | 400 | `period`, `metrics` (see §7.4, each with `series`), `cycleBreakdown[]`, `activity[]`, `repos[]` (sorted by PRs merged desc), `teams[]` |
| `/jira` | `weeks`, `team` | 200 | 400 | `period`, `metrics` (see §7.5, each with `series`; sprint metrics' series are per sprint), `flow[]`, `issueMix[]` (Stories, Tasks, Bugs), `backlogGrowth`, `sprints[]`, `teams[]` (incl. `jiraProject`) |
| `/dxi` | `snapshot`, `team` | 200 | 400 (team), 404 (unknown snapshot / none exist) | `snapshot`, `previousSnapshot`, `dxi { value, previous, p50, p75, p90 }`, `participation`, `drivers[]` (14), `outcomes[]` (3), `heatmap[]`, `timeSavings` |
| `/snapshots/:id/comments` | `driver`, `team` | 200 | 404 (snapshot), 400 (team) | `[{ id, driverKey, sentiment, body, teamId, teamName }]` |
| `/teams` | `weeks` | 200 | – | `[{ ...team, metrics }]` (Core 4 metrics + `dxi`; team_viewer: own team only) |
| `/sonar` | `weeks`, `team` | 200 | 400 | `period`, `asOf`, `metrics` (see §7.6), `issues[]` (bugs, vulnerabilities, code smells, hotspots per week), `coverage[]` (coverage, duplications per week), `repos[]` (latest state per project incl. `qualityGate`), `teams[]` |
| `/helix` | `weeks`, `team` | 200 | 400 | `period`, `metrics` (see §7.7), `flow[]` (user/alert inflow, resolved and open backlog per week), `severity[]` (critical/high/medium/low per week), `months[]` (`YYYY-MM` touched by the window), `inflowMonths` (`current`/`last` calendar-month inflow and `changePct`, null without incidents), `bySource[]` (+ `kind` User/Alert), `bySeverity[]` (+ `severity`), `byGroup[]`, `bySupplier[]`, `byBusinessUnit[]`, `byCategory[]` (each `name`, `inflow`, `resolved`, `open`, `major`, `mttrHours`, `techMttrHours`), `incidents[]` (most recent 200 in the window), `repos[]` (totals per service), `teams[]` (totals plus `monthly[month]`) |
| `/teams/:id` | `weeks` | 200 | 403 (team_viewer, other team), 404 | `team`, `overview`, `dxi`, `git` (metrics), `jira` (metrics), `sonar` (metrics), `helix` (metrics), `security` (metrics) |
| `/security` | `weeks`, `team` | 200 | 400 | `period`, `asOf` (last day of the window), `tools[]` (`key`, `name`, `description`, `current`/`previous` stats), `metrics` (see §7.8), `trend[]` (open findings per tool and open critical per week end), `repos[]` (stats + `tools[key]`), `teams[]` (stats + `tools[key]`) |

Rules:
- When `team` is set, `teams[]` in `/dora`, `/ai`, `/git`, `/jira` contains only that team, and `/git` `repos[]` contains only that team's repositories.
- `/dxi` without `snapshot` uses the latest snapshot; `previousSnapshot` is the one before it (or `null`).
- In `/jira`, org-wide sprints are grouped by start date and named `Sprint ending <end_date>`; team-scoped sprints keep their own names (e.g. `CHK Sprint 3`).

## 6. Data model

SQLite schema defined in `server/src/db.js` (`SCHEMA`). All child tables cascade on team/snapshot deletion. `isSeeded()` returns true only if **every** table in `TABLES` exists; otherwise the server reseeds on start (used to migrate after schema changes).

| Table | Key | Columns |
| --- | --- | --- |
| `teams` | `id` | `name` (unique), `group_name`, `manager`, `headcount`, `jira_project` |
| `repositories` | `id` | `name` (unique), `team_id`, `language` |
| `weekly_metrics` | `(team_id, week_start)` | `engineers`, `prs_merged`, `deployments`, `failed_deployments`, `lead_time_hours`, `recovery_time_hours`, `new_capability_pct`, `ai_active_users` |
| `ai_usage` | `(team_id, week_start, tool)` | `active_users`, `accepted_suggestions`, `time_saved_hours` |
| `git_weekly` | `(repo_id, week_start)` | `team_id`, `commits`, `prs_opened`, `prs_merged`, `lines_added`, `lines_deleted`, `large_prs`, `unreviewed_prs`, `review_comments`, `reviews`, `coding_hours`, `pickup_hours`, `review_hours`, `deploy_hours` |
| `jira_weekly` | `(team_id, week_start)` | `issues_created`, `issues_resolved`, `stories_resolved`, `tasks_resolved`, `bugs_resolved`, `bugs_created`, `story_points_completed`, `cycle_time_days`, `lead_time_days`, `wip`, `blocked` |
| `sonar_weekly` | `(repo_id, week_start)` | `team_id`, `ncloc`, `bugs`, `vulnerabilities`, `code_smells`, `security_hotspots`, `security_hotspots_reviewed`, `coverage`, `duplicated_lines_density`, `sqale_index` (minutes), `reliability_rating`, `security_rating`, `maintainability_rating` (1=A … 5=E), `quality_gate_passed` (0/1) |
| `helix_weekly` | `(repo_id, week_start)` | `team_id`, `inflow_user`, `inflow_alert`, `inflow_sev1..4` (1 = critical … 4 = low), `resolved_user`, `resolved_alert`, `resolved_sev1..4` (incidents raised that week and since resolved), `restore_hours_sev1..4` (Σ hours to restore resolved incidents), `change_caused` |
| `helix_incidents` | `id`, unique `incident_number` | `repo_id`, `team_id`, `week_start`, `severity` (1–4), `user_alert` (User/Alert), `reported_source`, `assigned_group`, `supplier`, `category` (App/Hardware/Others), `business_unit`, `major`, `change_caused`, `status`, `submitted_at`, `resolved_at` (NULL while open), `business_hours`, `tech_hours` — one row per incident counted in `helix_weekly` |
| `security_findings` | `id` | `repo_id`, `team_id`, `tool` (`snyk` \| `semgrep` \| `ghas`), `severity` (`critical` \| `high`), `opened_on`, `fixed_on` (NULL while open) |
| `jira_sprints` | `id` | `team_id`, `name`, `start_date`, `end_date`, `committed_points`, `added_points`, `completed_points`, `carried_over_points` |
| `drivers` | `key` | `name`, `category` (Flow state / Feedback loops / Cognitive load / Outcome), `description`, `p50`, `p75`, `p90`, `sort_order` |
| `snapshots` | `id` | `name`, `closed_at`, `participation_rate` (0–1) |
| `snapshot_scores` | `(snapshot_id, team_id, driver_key)` | `score` (0–100) |
| `comments` | `id` | `snapshot_id`, `team_id`, `driver_key`, `sentiment` (`positive`/`negative`), `body` |
| `data_source` | `id` (always 1) | `kind` (CHECK `sample`/`devlake`), `synced_at`, `details` (JSON) |

`data_source` was added to `TABLES`, so existing databases created before it are reseeded with sample data on next start. `resetSchema()` drops and recreates every table in `TABLES`; both `seed()` and `loadDevLake()` use it.

Indexes: `week_start` (+`team_id`) on weekly tables; `(start_date, team_id)` on `jira_sprints`; `(snapshot_id, driver_key)` on `comments`.

**Auth tables** (`AUTH_SCHEMA`, created with `IF NOT EXISTS` by `createAuth()`; not in `TABLES`, so seeding never drops them):

| Table | Key | Columns |
| --- | --- | --- |
| `users` | `id` | `email` (unique, `COLLATE NOCASE`), `name`, `password_hash` (`scrypt$N$r$p$salt$hash`, N=16384 r=8 p=1, 64-byte key, 16-byte salt), `role` (CHECK admin/org_viewer/team_viewer), `team_id` (required iff team_viewer – CHECK), `disabled`, `created_at`, `last_login_at` |
| `sessions` | `token_hash` (SHA-256 hex) | `user_id` (FK → users, cascade), `created_at`, `expires_at` (epoch ms); expired rows purged on each login |

`users.team_id` is deliberately not a foreign key because seeding drops and recreates `teams`; team validity is checked when users are created/updated and on every request (a team_viewer whose team no longer exists gets 403).

## 7. Metric definitions

Notation: *cur* = rows in the current window, *W* = weeks in the window, Σ = sum over rows. Weighted averages are used wherever a per-row average exists. Any division by zero yields `null`.

### 7.1 Core 4 (from `weekly_metrics`, `ai_usage`, snapshots)

| Key | Formula | Better |
| --- | --- | --- |
| `prsPerEngineer` | Σ prs_merged / Σ engineers (per engineer-week) | ↑ |
| `leadTimeHours` | Σ(lead_time_hours × prs_merged) / Σ prs_merged | ↓ |
| `deploysPerWeek` | Σ deployments / W | ↑ |
| `changeFailureRate` | Σ failed_deployments / Σ deployments × 100 | ↓ |
| `recoveryHours` | Σ(recovery_time_hours × failed) / Σ failed | ↓ |
| `newCapabilityPct` | Σ(new_capability_pct × engineers) / Σ engineers | ↑ |
| `aiAdoption` | Σ ai_active_users / Σ engineers × 100 | ↑ |
| `aiHoursSavedPerDev` | Σ ai_usage.time_saved_hours / Σ engineers | ↑ |
| `dxi` | Mean of the 14 core driver scores (headcount-weighted across teams) | ↑ |
| `easeOfDelivery`, `perceivedRate`, `perceivedQuality` | Outcome driver scores (headcount-weighted) | ↑ |
| `participation` | snapshot.participation_rate × 100 | ↑ |

Core 4 grouping (UI): **Speed** = prsPerEngineer (+ leadTime, deploysPerWeek, perceivedRate); **Effectiveness** = dxi (+ easeOfDelivery, participation); **Quality** = changeFailureRate (+ recoveryHours, perceivedQuality); **Impact** = newCapabilityPct (+ aiAdoption, aiHoursSavedPerDev).

### 7.2 DORA tiers

| Metric | Elite | High | Medium | Low |
| --- | --- | --- | --- | --- |
| Deployment frequency (deploys/day per team) | ≥ 1 | ≥ 1/7 | ≥ 1/30 | else |
| Lead time (hours) | < 24 | < 168 | < 720 | else |
| Change failure rate (%) | ≤ 5 | ≤ 10 | ≤ 15 | else |
| Recovery time (hours) | < 1 | < 24 | < 168 | else |

Org-level deployment frequency = deploysPerWeek / number of teams / 7.

### 7.3 DXI

- DXI benchmarks P50/P75/P90 = mean of core driver benchmarks.
- Opportunities = core drivers sorted by `score − p75` ascending, top 5.
- ROI: `hoursPerWeekPerPoint = engineers × 13 / 60`; `hoursPerWeekAtTarget = max(0, P75 − DXI) × engineers × 13 / 60` (DX research: 13 min/dev/week per DXI point).
- UI benchmark bands: ≥ P90 "Top 10%", ≥ P75 "Top 25%", ≥ P50 "Above median", else "Below median".

### 7.4 Git (from `git_weekly`)

| Key | Formula | Better |
| --- | --- | --- |
| `codingHours`, `pickupHours`, `reviewHours`, `deployHours` | PR-weighted mean of stage hours | ↓ |
| `cycleTimeHours` | coding + pickup + review + deploy (invariant: sum of stages equals cycle time) | ↓ |
| `avgPrSize` | Σ(lines_added + lines_deleted) / Σ prs_merged | ↓ |
| `prsPerWeek` / `commitsPerWeek` | Σ / W | ↑ |
| `prThroughput` | Σ prs_merged / (Σ engineers / W) — merged PRs per contributing engineer over the period (engineer-weeks from `weekly_metrics`) | ↑ |
| `reviewsPerPr` | Σ reviews / Σ prs_merged (submitted PR reviews) | ↑ |
| `reviewCommentsPerPr` | Σ review_comments / Σ prs_merged | ↑ |

`reviewHours` is used only for the cycle-time breakdown; it is not shown as a standalone metric.

### 7.5 Jira (from `jira_weekly`, `jira_sprints`)

| Key | Formula | Better |
| --- | --- | --- |
| `resolvedPerWeek` | Σ issues_resolved / W | ↑ |
| `cycleTimeDays` / `leadTimeDays` | Resolved-weighted mean | ↓ |
| `storyPointsPerWeek` | Σ story_points_completed / W | ↑ |
| `wip` | Σ wip / W | ↓ |
| `blockedPct` | Σ blocked / Σ wip × 100 | ↓ |
| `bugRatio` | Σ bugs_resolved / Σ issues_resolved × 100 | ↓ |
| `backlogGrowth` | Σ issues_created − Σ issues_resolved | ↓ |
| `sayDo` | Σ completed / Σ committed × 100 | ↑ |
| `scopeCreep` (label "Sprint volatility") | Σ added / Σ committed × 100 | ↓ |
| `carryOverPct` | Σ carried_over / (Σ committed + Σ added) × 100 | ↓ |

Sprints are included in a window when `start_date ≥ first week` and `end_date ≤ last week + 6 days`.

### 7.6 Sonar (from `sonar_weekly`)

Sonar values are point-in-time snapshots. A metric's value is the aggregate over all projects at the **last week** of the window, `previous` is the same at the last week of the previous window, and `series` holds the per-week aggregate.

| Key | Formula | Better |
| --- | --- | --- |
| `qualityGatePassPct` | Projects with `quality_gate_passed` / projects × 100 | ↑ |
| `coverage` / `duplications` | ncloc-weighted mean of `coverage` / `duplicated_lines_density` | ↑ / ↓ |
| `bugs` / `vulnerabilities` / `codeSmells` | Σ | ↓ |
| `securityHotspots` | Σ (security_hotspots − security_hotspots_reviewed), i.e. still to review | ↓ |
| `hotspotsReviewedPct` | Σ reviewed / Σ security_hotspots × 100 (null when there are none) | ↑ |
| `techDebtDays` | Σ sqale_index / 480 (8-hour days) | ↓ |
| `debtRatio` | Σ sqale_index / (Σ ncloc × 30) × 100 | ↓ |
| `reliabilityRating` / `securityRating` / `maintainabilityRating` | ncloc-weighted mean, 1 = A … 5 = E (shown as a letter) | ↓ |

### 7.7 Helix (from `helix_weekly` and `helix_incidents`)

BMC Helix incidents are attributed to the existing repositories (services) and their teams. Values are totals over the window by the week the incident was raised; `previous` is the previous window; `series` is per week. `monthly` groups the window's weeks by the calendar month of `week_start`.

| Key | Formula | Better |
| --- | --- | --- |
| `inflowIncidents` / `inflowUser` / `inflowAlert` | Σ (inflow_user + inflow_alert) / Σ inflow_user / Σ inflow_alert | ↓ |
| `resolvedIncidents` / `resolvedUser` / `resolvedAlert` | Σ resolved (same split) | ↑ |
| `criticalSeverity` / `highSeverity` / `mediumSeverity` / `lowSeverity` | Σ inflow_sev1 / sev2 / sev3 / sev4 | ↓ |
| `resolutionRate` | resolvedIncidents / inflowIncidents × 100 (null when no inflow) | ↑ |
| `changeCausedFailures` | Σ change_caused | ↓ |
| `mttrSev1` … `mttrSev4` | Σ restore_hours_sevN / Σ resolved_sevN (null when none resolved) | ↓ |
| `mttrHours` (business MTTR) | Σ restore hours / Σ resolved | ↓ |
| `techMttrHours` | Mean `tech_hours` of resolved incidents raised in the window | ↓ |
| `majorIncidents` | Incidents raised in the window with `major` = 1 | ↓ |
| `backlog` | Incidents submitted before the window end and unresolved at it (any submit date); `previous` at the window start, series at each week end | ↓ |

Incident-level breakdowns (`bySource`, `bySeverity`, `byGroup`, `bySupplier`, `byBusinessUnit`, `byCategory`) cover incidents raised in the window; their `inflow`/`resolved` sums equal `inflowIncidents`/`resolvedIncidents`. `inflowMonths` counts incidents raised in the calendar month containing the window end (up to the end) and in the previous month.

### 7.8 Security tools (from `security_findings`)

Snyk (SCA), Semgrep (SAST) and GitHub Advanced Security findings, attributed to the existing repositories and their teams. Stats are evaluated at the window end `end` (last week start + 6 days); `previous` uses the previous window; each `series` point is the same calculation for a single week (backlog boundary one week earlier). A finding is open at `end` when `fixed_on` is NULL or after `end`. Age = days from `opened_on` to `fixed_on`, or to `end` if still open.

| Key | Formula | Better |
| --- | --- | --- |
| `openCritical` / `openHigh` | Findings opened ≤ end and open at end | ↓ |
| `criticalRaised` / `highRaised` | Findings opened within the window | ↓ |
| `critical0to3` / `critical4to7` / `criticalOver7` | Critical raised in the window by age ≤ 3, 4–7, > 7 days | ↑ / ↓ / ↓ |
| `high0to10` / `high11to15` / `highOver15` | High raised in the window by age ≤ 10, 11–15, > 15 days | ↑ / ↓ / ↓ |
| `criticalPrevBacklog` / `highPrevBacklog` | Open at end, opened in the previous window (the report's "Q2 backlogs" for a quarter) | ↓ |
| `criticalOldBacklog` / `highOldBacklog` | Open at end, opened before the previous window ("old backlogs") | ↓ |
| `slaCompliance` | (critical0to3 + high0to10) / (criticalRaised + highRaised) × 100 | ↑ |
| `slaBreaches` | criticalOver7 + highOver15 | ↓ |
| `backlog` | Σ previous + older backlogs (both severities) | ↓ |
| `meanDaysToFix` | Mean age of findings raised and fixed within the window | ↓ |

## 8. Sample data (seed)

- Deterministic PRNG (`mulberry32`, default seed `20261215`); `seed(db, { weeks = 52, now, seedValue })`.
- 52 weeks ending at the last **complete** Monday-start week before `now`; holiday dampening (late Dec/early Jan × 0.55, August × 0.9).
- 10 teams in 5 groups (Commerce, Digital Experience, Platform, Data, Operations), each with a Jira project key and 2–3 repositories (≥ 20 repos total).
- 4 quarterly survey snapshots; 17 drivers (14 core + 3 outcome) with industry benchmarks; positive/negative comments per driver.
- AI tools: GitHub Copilot, Cursor, ChatGPT Enterprise, Claude Code.
- Git and Jira data are derived from the same weekly PR and lead-time figures so all dashboards are consistent. Sprints are 2 weeks.
- Sonar and Helix rows are seeded for every repository. Helix incidents are simulated per repo-week (rate by team skill and trend; failed deployments become change-caused incidents; severity mix and alert share vary by repo), and recent incidents are more likely to still be open. Each counted incident is also written to `helix_incidents` (attributes from a separate random stream, so weekly aggregates are unchanged): reported source weighted as in the Incident History report (Pagerduty/Netcool/Ignio for alerts; Email, Web, Phone, Self Service, … for users), team or shared support group, supplier (mostly Tata Consultancy Services), business unit, category, ~35% of Sev1 and ~3% of Sev2 major; `resolved_at` = submit + restore hours capped at the end of the last week.
- Security findings are simulated per repository and tool from 26 weeks before the first week (Snyk on every repository with the highest volume, Semgrep on every repository, GHAS on ~70%); volume falls and fix speed rises with team skill and trend, and some findings are never fixed (older backlog). Fixes after the last complete week are left open.
- Re-seeding drops and recreates all tables.

## 8a. DevLake sync

`npm run sync:devlake` reads the DevLake (v1.0.x) domain layer and **replaces** all data tables in one transaction (users/sessions kept). The window is the last `SYNC_WEEKS` complete Monday-start weeks (UTC). The service caches teams/weeks at start-up, so the server must be restarted after a sync. If no projects are found the local DB is left unchanged.

| This app | From DevLake |
| --- | --- |
| Teams | One per DevLake project (sorted by name). Defaults: group `DevLake`, manager `—`, headcount = distinct PR authors merging in the last 12 weeks (≥ 1), `jira_project` = most common issue-key prefix. Overridable via `DEVLAKE_TEAMS_FILE` |
| Ownership | `project_mapping` (`repos`, `boards`, `cicd_scopes`); a scope mapped to several projects is counted once under the first (warning) |
| `git_weekly` | `pull_requests` (+ `additions`/`deletions`), `pull_request_comments` (excluding the author's own), `commits`/`repo_commits`, stage times from `project_pr_metrics` (minutes → hours, mean over merged PRs, missing = 0). Large PR = > 500 changed lines; unreviewed = no non-author comments |
| `weekly_metrics` | engineers = distinct PR authors per week; lead time = mean `pr_cycle_time` of merged PRs; deployments = `cicd_deployments` with `result = SUCCESS` and `environment = PRODUCTION` by finish week; failed = deployments linked in `project_incident_deployment_relationships`; recovery = latest linked incident resolution − deployment finish; `new_capability_pct` = stories ÷ resolved issues × 100; `ai_active_users` = 0 |
| `jira_weekly` | `issues` via `board_issues`. `REQUIREMENT`/`STORY` → stories, `BUG` → bugs, others → tasks; incidents, epics and sub-tasks excluded. Cycle time = resolution − first `IN_PROGRESS` in `issue_changelogs` (else created). WIP/blocked evaluated at week end from changelog history (current status if no history); blocked = original status matching `block|imped|on hold` |
| `jira_sprints` | Finished `sprints` (via `board_sprints`) started within the window. Committed = points of `sprint_issues` created at or before sprint start, added = created after; completed = resolved within the sprint; DevLake's `committed_story_point`/`completed_story_point` win when > 0 |
| Survey, AI | Not available in DevLake: `snapshots`, `snapshot_scores`, `comments`, `ai_usage` stay empty (DXI page shows no snapshot, `/dxi` → 404; AI page is empty) |

Every team × week and repo × week gets a row so series have no gaps. Missing optional DevLake tables produce warnings and empty metrics rather than failures. Jira changelog collection must be enabled in DevLake (`ENABLE_SUBTASKS_BY_DEFAULT` in `devlake/env.example`).

## 9. Non-functional requirements

- **NFR-1** No native build dependencies (uses `node:sqlite`).
- **NFR-2** All SQL uses prepared statements with bound parameters; query params are validated (`weeks` whitelist, numeric team/snapshot ids).
- **NFR-3** Endpoint responses are computed in-process from SQLite; static lookups (teams, drivers, snapshots, repositories) are loaded once when the service is created.
- **NFR-4** Production serves the SPA and API from one origin (port 4000) with SPA fallback to `index.html`. CORS is not enabled; in development the Vite proxy keeps requests same-origin.
- **NFR-5** Missing data renders as `—` in the UI rather than failing.
- **NFR-6** Security headers on all responses: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`; `X-Powered-By` disabled.
- **NFR-7** Passwords use async scrypt with constant-time comparison; session tokens are 256-bit random values stored only as hashes. Rate-limit state is in memory (per process).
- **NFR-8** Production deployments must use HTTPS with `NODE_ENV=production` so the session cookie is `Secure`.
- **NFR-9** PDF reports are generated entirely in the browser with vector drawing (no screenshots, no server rendering); `jspdf` is loaded on demand in a separate chunk.

## 10. Testing

`server/test/api.test.js` seeds an in-memory DB with `now = 2026-12-15`, runs with auth **disabled**, and verifies:

| # | Test | Asserts |
| --- | --- | --- |
| T0 | auth disabled | `/auth/config` → `{ enabled: false }`; data endpoints public; `/auth/me`, `/auth/login`, `/users` → 404 |
| T1 | meta | 10 teams, 4 snapshots, 52 weeks, `source.kind = 'sample'` |
| T2 | overview | Core 4 metrics have numeric value + previous; 12-point series; 5 opportunities |
| T3 | team filter | Team scope changes results; unknown team → 400 |
| T4 | dora | Valid tier; 10 teams |
| T5 | dxi | 14 drivers, 3 outcomes, 10 heatmap rows; comments exist; unknown snapshot → 404 |
| T6 | ai / team detail | Copilot present; 12 usage weeks; team detail; unknown team → 404 |
| T7 | git | Numeric metrics; stage hours sum to cycle time; 12-week breakdown; 10 teams; ≥ 20 repos; team scoping; 400 on unknown team |
| T8 | jira | Numeric metrics; 0 < say/do ≤ 120; 12 flow weeks; issue mix order; ≥ 5 sprints; team scoping incl. `jiraProject`; team detail has git + jira + sonar + helix |
| T9 | helix | Numeric metrics with 12-point series; user + alert = inflow; severities sum to inflow; resolved ≤ inflow; resolution rate formula; repo, team and monthly totals reconcile; team scoping; 400 on unknown team |
| T10 | helix coverage | Every repository has Helix rows for its team; resolved ≤ inflow per row; incident rows reconcile with weekly totals, resolve after submission and by the last week end; sample DB without Helix rows or incidents is re-seeded |
| T10a | helix incidents | Backlog, major incidents and tech MTTR with 12-point series; every breakdown sums to inflow/resolved; severity order; flow backlog = metric; team backlog sums; current/last month; 200 incidents newest first; team scoping |
| T11 | security | Three tools; numeric metrics with 13-point series; SLA buckets sum to raised; breaches and backlog formulas; tool, team and repo totals reconcile; trend matches open counts; team scoping; 400 on unknown team; team detail has security |
| T12 | security coverage | Every repository has findings for its team; no fix dates after the last complete week; sample DB without findings is re-seeded |

`server/test/auth.test.js` runs with `authEnabled: true` (admin, org_viewer and team_viewer for team 2):

| # | Test | Asserts |
| --- | --- | --- |
| A1 | password hashing | scrypt format, no plaintext, verify true/false |
| A2 | authentication required | `/auth/config` → `{ enabled: true }`; all data, user and `/auth/me` endpoints → 401 without/with forged cookie; `/health` public |
| A3 | login / me / logout | Case-insensitive email; no hash in response; `HttpOnly` + `SameSite=Strict`; logout invalidates session |
| A4 | invalid credentials | Same 401 message for unknown user and wrong password; 400 on empty body |
| A5 | rate limiting | 5 failures → 429 with `Retry-After`, even with correct password |
| A6 | CSRF | Foreign `Origin` on POST → 403 |
| A7 | org_viewer | Sees all 10 teams and any team; 403 on user management |
| A8 | team_viewer | Meta/teams/dora/ai/git/jira/dxi/comments scoped to own team; implicit = explicit scope; other or unknown team → 403 |
| A9 | admin user management | Validation (email, password length, role, team requirement), 409 duplicate, create/update/delete, role change revokes sessions, disabled user cannot log in, self-protection rules |
| A10 | change password | Wrong current / weak new → 400; current session kept, others revoked; new password works |
| A11 | bootstrap admin | Generated password when env unset; no-op when users exist; uses `ADMIN_EMAIL`/`ADMIN_PASSWORD` |

`server/test/devlake.test.js` runs `transform()` on fixture DevLake rows (`now = 2026-12-15`, 4 weeks), loads them with `loadDevLake()` and checks the API:

| # | Test | Asserts |
| --- | --- | --- |
| D1 | date helpers | DevLake datetimes parsed as UTC; Monday week bucketing; window weeks |
| D2 | teams / ownership | Projects → teams sorted, team config overrides, Jira key prefix, headcount, duplicate mapping warning, full repo/team × week grid |
| D3 | git | Commits, opened/merged, lines, large/unreviewed PRs, comments, stage hours from `project_pr_metrics` |
| D4 | DORA | Engineers, lead time, deployments, failed deployments, recovery hours, new capability, AI = 0 |
| D5 | jira | Created/resolved, cycle/lead days from changelog, WIP/blocked at week end, incidents excluded |
| D6 | sprints | Only finished sprints; committed/added/completed/carried-over points |
| D7 | API | `/meta` `source = devlake` + `syncedAt`, 0 snapshots; all dashboards 200 (Sonar, Helix and Security tools empty); `/dxi` → 404 |

The MySQL queries in `source.js` are not covered by automated tests.

PDF reports (§4.4) have no automated tests; they were smoke-tested by generating the full, team-scoped, section and single-metric PDFs against a seeded server and checking the rendered pages.

New endpoints or metrics **must** add a corresponding test row here and in the test file.

## 11. Future work / open items

- ~~Ingest GitHub, CI/CD, Jira and incident data~~ – done via DevLake sync (§8a). Still open: survey (DXI) and AI-tool usage ingestion, scheduled/incremental sync, live reload after sync, an integration test for `source.js` against MySQL.
- Single sign-on (Microsoft Entra ID / OIDC) as an alternative to built-in passwords.
- Shared store for rate limiting and an audit log of user-management actions if running multiple instances.
- Schema migrations instead of drop-and-reseed.
- Client-side unit tests for `metrics.ts` / `format.ts`, the auth UI and the report builder (`report.ts`).
- Scheduled/emailed reports and Excel export.

## 12. Maintaining this spec

Update this file **in the same change** whenever you:

1. Add/remove/rename an API endpoint, parameter, response field or error code → §5.
2. Change authentication, sessions, roles or access rules (`auth.js`, `teamOf` in `index.js`) → §4.3, §5.1, §9.
3. Change `SCHEMA`/`TABLES`/`AUTH_SCHEMA` in `db.js` → §6 (and note reseed impact).
4. Add or change a metric formula in `service.js` or a definition in `client/src/lib/metrics.ts` → §7.
5. Add/remove a route or nav item in `App.tsx` / `Layout.tsx` → §4.2.
6. Change seed shape (teams, weeks, tools, drivers) → §8 and test expectations in §10.
7. Change scripts, env vars or runtime versions → §3.
8. Add or change tests → §10.

Then add a row to the change log below and bump **Last updated**. Keep `README.md` consistent with this spec.

## Change log

| Date | Change | Sections |
| --- | --- | --- |
| 2026-12-16 | Initial spec covering baseline (Org, DORA, DXI, AI, Teams) and the Git + Jira metrics change: new tables `repositories`, `git_weekly`, `jira_weekly`, `jira_sprints`, `teams.jira_project`; endpoints `/api/git`, `/api/jira`; Git/Jira in `/api/teams/:id`; pages `/dashboard/git`, `/dashboard/jira`; "Data sources" nav; `days` format kind; `isSeeded()` auto-reseed on schema change; tests T7–T8. | All |
| 2026-12-16 | Authentication & authorization: built-in email/password login with scrypt + hashed session cookie; roles admin / org_viewer / team_viewer with team scoping; login rate limiting; same-origin check; security headers; `/api/auth/*` and admin `/api/users/*`; `users` and `sessions` tables (kept across reseeds); bootstrap admin via `ADMIN_EMAIL`/`ADMIN_PASSWORD`; new env vars `NODE_ENV`, `TRUST_PROXY`; removed `cors`; pages Sign in, `/account`, `/admin/users`; tests A1–A11. | 1, 2, 3, 4.1–4.3, 5, 6, 9, 10, 11 |
| 2026-12-16 | Authentication disabled by default: new `AUTH_ENABLED` env var (default off) and `createApp(db, { authEnabled })` option; public `GET /api/auth/config`; when off, requests run as a read-only guest with org-wide access, auth/user endpoints return 404, no bootstrap admin, client skips sign-in and hides Account/Users/Sign out. Auth code, tables and tests retained (A-tests run with auth on); new test T0. | 1, 2, 3, 4.2, 4.3, 5.1, 10 |
| 2026-12-16 | Apache DevLake sync: `npm run sync:devlake` (`server/src/devlake/*`, `sync-devlake-cli.js`, `mysql2` dependency) rebuilds data tables from DevLake; local stack `devlake/docker-compose.yml` + `npm run devlake:up/down`; new `data_source` table (triggers reseed of existing DBs), `resetSchema()`; `/api/meta` `source`; TopBar shows a Sample data / DevLake badge; env vars `DEVLAKE_DB_URL`, `DEVLAKE_PROJECTS`, `DEVLAKE_TEAMS_FILE`, `SYNC_WEEKS`; tests D1–D7. | 1, 2, 3, 4.2, 5.2, 6, 8a, 10, 11 |
| 2026-12-16 | Downloadable PDF reports: new `/reports` page (nav section Reports, team selector in top bar) with full/section/per-metric downloads using current filters; client-side generation with lazily loaded `jspdf` (`report.ts`, `reportPdf.ts`); cover summary, KPI boxes, trend and team charts; no API changes. | 1, 2, 4.2, 4.4, 9, 10, 11 |
| 2026-12-18 | Sonar metrics: new `sonar_weekly` table (triggers reseed), seeded per repository; `GET /api/sonar`; `sonar` in `/api/teams/:id`; page `/dashboard/sonar` under Data sources; Sonar section in Team detail and reports; `rating` format kind (A–E). DevLake sync leaves `sonar_weekly` empty (empty state). Sonar rows use the existing `repositories` and `teams`; `isSeeded()` also reseeds sample databases that have repositories but no Sonar rows. | 4.1, 4.4, 5.2, 6, 7.6 |
| 2026-12-23 | Security tools (Snyk, Semgrep, GHAS vulnerability SLA, as in the Engineering Office holistic trend report): new `security_findings` table (triggers reseed), seeded per existing repository/team; `GET /api/security`; `security` in `/api/teams/:id`; page `/dashboard/security` under Data sources; Security tools section in Team detail and reports; `isSeeded()` reseeds sample DBs without findings. DevLake sync leaves it empty (empty state). Tests T11–T12. | 4.2, 4.4, 5.2, 6, 7.8, 8, 10 |
| 2026-12-23 | Helix metrics (BMC Helix incidents, as in the Engineering Office holistic trend report): new `helix_weekly` table (triggers reseed), seeded per existing repository/team; `GET /api/helix`; `helix` in `/api/teams/:id`; page `/dashboard/helix` under Data sources; Helix section in Team detail and reports; `isSeeded()` reseeds sample DBs without Helix rows. DevLake sync leaves `helix_weekly` empty (empty state). Tests T9–T10. | 4.2, 4.4, 5.2, 6, 7.7, 8, 10 |
| 2026-12-23 | Helix Incident History data (from the M&S Incident History Power BI report): new `helix_incidents` table (triggers reseed); `/api/helix` adds `techMttrHours`, `majorIncidents`, `backlog`, `flow[].backlog`, `inflowMonths`, breakdowns by source/severity/group/supplier/business unit/category and `incidents[]`; dashboard adds the corresponding cards, charts, tables and a filterable incident summary; `mttrHours` relabelled Business MTTR. Test T10a. | 4.2, 5.2, 6, 7.7, 8, 10 |
| 2026-12-18 | CSV report downloads: every PDF download on `/reports` (full, section, metric) has a CSV alternative generated client-side by `reportCsv.ts`; `reportFileName()` takes an extension; no API changes. | 2, 4.2, 4.4 |
