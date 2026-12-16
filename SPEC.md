# DX Enterprise – Specification

> **Living document.** This spec must be updated in the same change as any code that alters behaviour, API contracts, the data model, metric formulas, routes or tooling. See [§12 Maintaining this spec](#12-maintaining-this-spec) and the [Change log](#change-log).

| Field        | Value                                    |
| ------------ | ---------------------------------------- |
| Product      | DX Enterprise – Developer Productivity Platform |
| Version      | 1.0.0 (`package.json`)                   |
| Status       | Draft – sample data only                 |
| Last updated | 2026-12-16 (authentication disabled by default via `AUTH_ENABLED`) |

---

## 1. Purpose and scope

DX Enterprise is a full-stack engineering intelligence app modelled on the [DX](https://getdx.com) organisation dashboard. It measures developer productivity and experience using:

- **DX Core 4** – Speed, Effectiveness, Quality, Impact
- **DORA** – deployment frequency, lead time, change failure rate, recovery time
- **DXI** – Developer Experience Index from quarterly survey snapshots (14 drivers + 3 outcomes)
- **AI impact** – adoption, active users per tool, time saved
- **Git metrics** – PR cycle time stages, PR size, review health, code activity
- **Jira metrics** – issue flow, cycle/lead time, velocity, sprint predictability

**In scope:** read-only dashboards over a local SQLite database populated with deterministic sample data. Built-in email/password authentication, role-based authorization and admin user management (§4.3) are implemented but **disabled by default**; set `AUTH_ENABLED=true` to turn them on.

**Out of scope (current):** single sign-on (OIDC/SAML), real data ingestion (GitHub, CI/CD, Jira, incident and survey tools), write APIs for metric data, multi-tenancy.

## 2. Architecture

```
Browser (React SPA, :5173 dev)
   │  fetch /api/*  (Vite proxy in dev)
   ▼
Express 5 API (:4000)  ──► service.js (aggregation + metric formulas)
   │                              │
   │ serves client/dist in prod   ▼
   ▼                        SQLite (node:sqlite) server/data/dx.db
```

| Layer    | Tech                                                                | Location          |
| -------- | ------------------------------------------------------------------- | ----------------- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, React Router | `client/`         |
| Backend  | Node.js ≥ 22.13, Express 5                                          | `server/src/`     |
| Database | SQLite via built-in `node:sqlite` (WAL mode, FKs on)                | `server/data/dx.db` |
| Tests    | `node:test` integration tests against in-memory DB                  | `server/test/`    |

Key modules:

| File                     | Responsibility                                                            |
| ------------------------ | ------------------------------------------------------------------------- |
| `server/src/index.js`    | `createApp(db, { authEnabled = AUTH_ENABLED === 'true', ...authOptions })` – security headers, routes, optional auth wiring, team scoping, static hosting, error handler; on start auto-seeds if any table is missing and, when auth is enabled, bootstraps the first admin |
| `server/src/auth.js`     | `createAuth(db)` – password hashing, sessions, login rate limiting, same-origin check, `requireAuth`/`requireRole`, `/api/auth/*` and `/api/users/*` routers; `createUser()`, `ensureBootstrapAdmin()` |
| `server/src/db.js`       | `SCHEMA`, `TABLES`, `AUTH_SCHEMA`, `ensureAuthSchema()`, `openDb()`, `isSeeded()` |
| `server/src/service.js`  | `createService(db)` – all aggregations and metric formulas                |
| `server/src/seed.js`     | Deterministic sample data generator (`seed(db, { weeks, now, seedValue })`) |
| `server/src/seed-cli.js` | `npm run seed` entry point; prints row counts                             |
| `client/src/lib/api.ts`  | Typed API response models, `apiGet`/`apiSend`, fetch hook; broadcasts `dx:unauthorized` on 401 |
| `client/src/lib/auth.tsx` | `AuthProvider` / `useAuth` – current user, login, logout, role labels  |
| `client/src/lib/metrics.ts` | Metric display definitions (label, unit, polarity, help), Core 4 layout, heat/benchmark colouring |
| `client/src/lib/filters.ts` | URL-synced `weeks` / `team` filters                                    |
| `client/src/lib/format.ts`  | Value formatters by `Kind`                                             |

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

| Command               | Effect                                                     |
| --------------------- | ---------------------------------------------------------- |
| `npm run install:all` | Install root, server and client dependencies              |
| `npm run seed`        | Drop and recreate all sample-data tables with 52 weeks of data (users and sessions are kept) |
| `npm run dev`         | API on :4000 + Vite UI on :5173 (`concurrently`)           |
| `npm run build`       | Build client to `client/dist`                              |
| `npm start`           | Serve API and built SPA on :4000                           |
| `npm test`            | Run server integration tests                               |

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
| `/dashboard/git`   | Git metrics         | PR cycle time split into coding/pickup/review/deploy; PR size; throughput; commits per engineer; review depth; unreviewed PRs; large PRs; weekly activity; team and repository tables |
| `/dashboard/jira`  | Jira metrics        | Issues resolved; cycle/lead time; velocity; say/do; scope creep; carry-over; WIP; blocked; bug ratio; created-vs-resolved flow; work mix; sprint predictability; per-project team table |
| `/teams`           | Teams               | Team cards |
| `/teams/:id`       | Team detail         | Core 4, DXI, Git and Jira highlights, strengths and opportunities |
| `/account`         | Account             | Profile (name, email, role, team) and change password |
| `/admin/users`     | Users (admin only)  | Add user; change role/team; enable/disable; reset password; delete. Own account cannot change role, be disabled or be deleted. Route is not registered for non-admins (falls through to 404) |
| `*`                | Not found           | 404 page |

When auth is enabled and there is no valid session, every route renders the **Sign in** page in place (the URL is kept, so the user lands on the requested page after signing in). When auth is disabled there is no sign-in page; `/account` and `/admin/users` are not registered, and the sidebar footer shows "Guest" / "Sign-in disabled" without Account/Sign out controls.

Navigation sections: **Dashboards** (Org, DORA, DXI, AI), **Data sources** (Git, Jira), **Organization** (Teams), **Administration** (Users – admin only). The sidebar footer shows the signed-in user and role, an Account link and a Sign out button.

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
| `/meta` | – | 200 | – | `teams[]`, `groups[]`, `snapshots[]`, `drivers[]`, `weeks { first, last, count }` (team_viewer: own team/group only) |
| `/overview` | `weeks`, `team` | 200 | 400 | `period`, `snapshot`, `metrics` (Core 4 MetricValues), `throughput[]`, `dxiTrend[]`, `opportunities[]` (≤ 5) |
| `/dora` | `weeks`, `team` | 200 | 400 | `period`, `metrics` (`deploymentFrequency`, `leadTimeHours`, `changeFailureRate`, `recoveryHours` with `tier` + `series`), `teams[] { values, tiers }` |
| `/ai` | `weeks`, `team` | 200 | 400 | `period`, `tools[]`, `metrics` (`adoption`, `weeklyActiveUsers`, `timeSavedHours`, `hoursPerUserPerWeek`), `usageByWeek[]`, `toolSummary[]`, `teams[]` |
| `/git` | `weeks`, `team` | 200 | 400 | `period`, `metrics` (see §7.4, each with `series`), `cycleBreakdown[]`, `activity[]`, `repos[]` (sorted by PRs merged desc), `teams[]` |
| `/jira` | `weeks`, `team` | 200 | 400 | `period`, `metrics` (see §7.5, each with `series`; sprint metrics' series are per sprint), `flow[]`, `issueMix[]` (Stories, Tasks, Bugs), `backlogGrowth`, `sprints[]`, `teams[]` (incl. `jiraProject`) |
| `/dxi` | `snapshot`, `team` | 200 | 400 (team), 404 (unknown snapshot / none exist) | `snapshot`, `previousSnapshot`, `dxi { value, previous, p50, p75, p90 }`, `participation`, `drivers[]` (14), `outcomes[]` (3), `heatmap[]`, `timeSavings` |
| `/snapshots/:id/comments` | `driver`, `team` | 200 | 404 (snapshot), 400 (team) | `[{ id, driverKey, sentiment, body, teamId, teamName }]` |
| `/teams` | `weeks` | 200 | – | `[{ ...team, metrics }]` (Core 4 metrics + `dxi`; team_viewer: own team only) |
| `/teams/:id` | `weeks` | 200 | 403 (team_viewer, other team), 404 | `team`, `overview`, `dxi`, `git` (metrics), `jira` (metrics) |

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
| `git_weekly` | `(repo_id, week_start)` | `team_id`, `commits`, `prs_opened`, `prs_merged`, `lines_added`, `lines_deleted`, `large_prs`, `unreviewed_prs`, `review_comments`, `coding_hours`, `pickup_hours`, `review_hours`, `deploy_hours` |
| `jira_weekly` | `(team_id, week_start)` | `issues_created`, `issues_resolved`, `stories_resolved`, `tasks_resolved`, `bugs_resolved`, `bugs_created`, `story_points_completed`, `cycle_time_days`, `lead_time_days`, `wip`, `blocked` |
| `jira_sprints` | `id` | `team_id`, `name`, `start_date`, `end_date`, `committed_points`, `added_points`, `completed_points`, `carried_over_points` |
| `drivers` | `key` | `name`, `category` (Flow state / Feedback loops / Cognitive load / Outcome), `description`, `p50`, `p75`, `p90`, `sort_order` |
| `snapshots` | `id` | `name`, `closed_at`, `participation_rate` (0–1) |
| `snapshot_scores` | `(snapshot_id, team_id, driver_key)` | `score` (0–100) |
| `comments` | `id` | `snapshot_id`, `team_id`, `driver_key`, `sentiment` (`positive`/`negative`), `body` |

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
| `commitsPerEngineer` | Σ commits / Σ engineers (engineer-weeks from `weekly_metrics`) | ↑ |
| `reviewCommentsPerPr` | Σ review_comments / Σ prs_merged | ↑ |
| `unreviewedPct` | Σ unreviewed_prs / Σ prs_merged × 100 | ↓ |
| `largePrPct` | Σ large_prs (> 500 changed lines) / Σ prs_merged × 100 | ↓ |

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
| `scopeCreep` | Σ added / Σ committed × 100 | ↓ |
| `carryOverPct` | Σ carried_over / (Σ committed + Σ added) × 100 | ↓ |

Sprints are included in a window when `start_date ≥ first week` and `end_date ≤ last week + 6 days`.

## 8. Sample data (seed)

- Deterministic PRNG (`mulberry32`, default seed `20261215`); `seed(db, { weeks = 52, now, seedValue })`.
- 52 weeks ending at the last **complete** Monday-start week before `now`; holiday dampening (late Dec/early Jan × 0.55, August × 0.9).
- 10 teams in 5 groups (Commerce, Digital Experience, Platform, Data, Operations), each with a Jira project key and 2–3 repositories (≥ 20 repos total).
- 4 quarterly survey snapshots; 17 drivers (14 core + 3 outcome) with industry benchmarks; positive/negative comments per driver.
- AI tools: GitHub Copilot, Cursor, ChatGPT Enterprise, Claude Code.
- Git and Jira data are derived from the same weekly PR and lead-time figures so all dashboards are consistent. Sprints are 2 weeks.
- Re-seeding drops and recreates all tables.

## 9. Non-functional requirements

- **NFR-1** No native build dependencies (uses `node:sqlite`).
- **NFR-2** All SQL uses prepared statements with bound parameters; query params are validated (`weeks` whitelist, numeric team/snapshot ids).
- **NFR-3** Endpoint responses are computed in-process from SQLite; static lookups (teams, drivers, snapshots, repositories) are loaded once when the service is created.
- **NFR-4** Production serves the SPA and API from one origin (port 4000) with SPA fallback to `index.html`. CORS is not enabled; in development the Vite proxy keeps requests same-origin.
- **NFR-5** Missing data renders as `—` in the UI rather than failing.
- **NFR-6** Security headers on all responses: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`; `X-Powered-By` disabled.
- **NFR-7** Passwords use async scrypt with constant-time comparison; session tokens are 256-bit random values stored only as hashes. Rate-limit state is in memory (per process).
- **NFR-8** Production deployments must use HTTPS with `NODE_ENV=production` so the session cookie is `Secure`.

## 10. Testing

`server/test/api.test.js` seeds an in-memory DB with `now = 2026-12-15`, runs with auth **disabled**, and verifies:

| # | Test | Asserts |
| --- | --- | --- |
| T0 | auth disabled | `/auth/config` → `{ enabled: false }`; data endpoints public; `/auth/me`, `/auth/login`, `/users` → 404 |
| T1 | meta | 10 teams, 4 snapshots, 52 weeks |
| T2 | overview | Core 4 metrics have numeric value + previous; 12-point series; 5 opportunities |
| T3 | team filter | Team scope changes results; unknown team → 400 |
| T4 | dora | Valid tier; 10 teams |
| T5 | dxi | 14 drivers, 3 outcomes, 10 heatmap rows; comments exist; unknown snapshot → 404 |
| T6 | ai / team detail | Copilot present; 12 usage weeks; team detail; unknown team → 404 |
| T7 | git | Numeric metrics; stage hours sum to cycle time; 12-week breakdown; 10 teams; ≥ 20 repos; team scoping; 400 on unknown team |
| T8 | jira | Numeric metrics; 0 < say/do ≤ 120; 12 flow weeks; issue mix order; ≥ 5 sprints; team scoping incl. `jiraProject`; team detail has git + jira |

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

New endpoints or metrics **must** add a corresponding test row here and in the test file.

## 11. Future work / open items

- Replace `seed.js` with ingestion from GitHub, CI/CD, Jira, incident and survey tools writing to the same tables.
- Single sign-on (Microsoft Entra ID / OIDC) as an alternative to built-in passwords.
- Shared store for rate limiting and an audit log of user-management actions if running multiple instances.
- Schema migrations instead of drop-and-reseed.
- Client-side unit tests for `metrics.ts` / `format.ts` and the auth UI.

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
