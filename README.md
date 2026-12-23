# DX Enterprise – Developer Productivity Platform

A full-stack engineering intelligence app modelled on the [DX](https://getdx.com) organisation dashboard. It measures developer productivity and experience with the **DX Core 4** framework, **DORA** metrics, the **Developer Experience Index (DXI)**, **AI tool impact**, **Git** and **Jira** delivery metrics, **Sonar** code quality metrics, **BMC Helix** incident metrics and **security tools** (Snyk, Semgrep, GHAS) vulnerability SLA.

The full specification (API contracts, data model, metric formulas, tests) is in [SPEC.md](SPEC.md). Update it in the same change as any behaviour change.

## Stack

| Layer    | Tech                                                                 |
| -------- | -------------------------------------------------------------------- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, React Router, jsPDF  |
| Backend  | Node.js (≥ 22.13), Express 5                                         |
| Database | SQLite via Node’s built-in `node:sqlite` (no native build needed)     |

## Getting started

```powershell
npm run install:all   # install root, server and client dependencies
npm run seed          # (re)create server/data/dx.db with 52 weeks of sample data
npm run dev           # API on http://localhost:4000, UI on http://localhost:5173
```

Open http://localhost:5173/dashboard/org.

Authentication is **disabled by default**, so every dashboard is open with read-only access to all teams. To turn on sign-in, roles and user management, start the server with `AUTH_ENABLED=true` (PowerShell: `$env:AUTH_ENABLED='true'; npm run dev`).

With auth enabled, the first start creates an admin account if there are no users. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters) to choose the credentials; otherwise it uses `admin@dx.local` and prints a generated password once in the server log. Add further users from **Administration → Users**.

Production mode: `npm run build` then `npm start` with `NODE_ENV=production` behind HTTPS (the session cookie is then `Secure`). Express serves `client/dist` on port 4000. Set `TRUST_PROXY` (e.g. `1`) when running behind a load balancer.

Tests: `npm test` runs the API integration tests against an in-memory database, plus DevLake mapping tests.

## Features

- **Organization dashboard** (`/dashboard/org`): Core 4 (Speed, Effectiveness, Quality, Impact) with period-over-period deltas and sparklines, throughput trends, DXI versus P50/P75/P90 benchmarks, a sortable team-comparison heatmap, and top improvement opportunities.
- **DORA metrics** (`/dashboard/dora`): deployment frequency, lead time, change failure rate and recovery time, with Elite/High/Medium/Low tiers per team.
- **Developer experience** (`/dashboard/dxi`): quarterly snapshot selector, 14 drivers grouped by Flow state, Feedback loops and Cognitive load, benchmark bars, developer comments per driver, ROI estimate (13 min/dev/week per DXI point), and a team × driver heatmap.
- **AI impact** (`/dashboard/ai`): adoption, weekly active users by tool, time saved, and an adoption-versus-throughput scatter.
- **Git metrics** (`/dashboard/git`): PR cycle time split into coding, pickup, review and deploy stages; PR size; throughput; PR throughput (merged PRs per contributing engineer); reviews per PR; review depth; weekly code activity; plus team and repository tables.
- **Jira metrics** (`/dashboard/jira`): issues resolved, issue cycle and lead time, velocity, sprint say/do ratio, sprint volatility, carry-over, WIP, blocked work and bug ratio; created-vs-resolved flow, work mix and sprint predictability charts; plus a per-project team table.
- **Sonar metrics** (`/dashboard/sonar`): quality gate pass rate, coverage, duplications, bugs, vulnerabilities, code smells, security hotspots, technical debt and A–E reliability/security/maintainability ratings (latest state at the end of the period); issue and coverage trends, a team heatmap and a per-project table. Sample data only; DevLake sync leaves it empty.
- **Helix metrics** (`/dashboard/helix`): BMC Helix incident inflow (user/alert), resolved incidents, severity mix, resolution rate, change caused failures and MTTR per severity for the existing teams and repositories (services); open backlog, major incidents and business vs tech MTTR; current vs last month inflow; inflow vs resolved vs backlog and severity charts; inflow/resolved by reported source (Pagerduty, Netcool, Email, Web, …) and assigned group; resolved by severity and source with business/tech MTTR; supplier, business unit and category tables and a filterable incident summary (as in the Incident History report); a monthly-by-team table matching the Engineering Office holistic trend report, a team heatmap and a per-service table. Sample data only; DevLake sync leaves it empty.
- **Security tools** (`/dashboard/security`): critical/high findings from Snyk, Semgrep and GitHub Advanced Security for the existing teams and repositories: open counts, SLA compliance (critical ≤ 3 days, high ≤ 10 days), breaches, previous-period and older backlogs, mean time to fix; per-tool cards, an open-findings trend, a Vulnerability SLA table by team (per tool, matching the Engineering Office holistic trend report) and a per-repository table. Sample data only; DevLake sync leaves it empty.
- **Teams** (`/teams`, `/teams/:id`): team cards and per-team drill-downs (Core 4, Git, Jira, Sonar, Helix and Security tools highlights, strengths and opportunities).
- **Reports** (`/reports`): downloadable PDF reports (or CSV data exports) for the selected team and time range. Download a full report (choose sections), a single section, or a single metric. Each metric shows current vs previous, change, tier or benchmark, a trend chart and a team comparison chart. PDFs are generated in the browser with jsPDF; CSVs contain the same data (summary, trend, team and benchmark rows) as one flat table.
- Global filters for team and time range (4/12/26 weeks), kept in the URL so views can be shared.
- **Authentication & roles** (off by default; `AUTH_ENABLED=true`): email/password sign-in with HttpOnly session cookies. `admin` sees everything and manages users (`/admin/users`), `org_viewer` sees all teams, and `team_viewer` sees only their own team. Users can change their password at `/account`.

## API

When `AUTH_ENABLED=true`, all endpoints except `/api/health`, `/api/auth/config` and `/api/auth/login` require a signed-in session. When disabled (default), data endpoints are public and the auth/user endpoints other than `/api/auth/config` return 404.

| Endpoint                                   | Params                          |
| ------------------------------------------ | ------------------------------- |
| `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me` · `POST /api/auth/password` | JSON body |
| `GET/POST /api/users` · `PATCH/DELETE /api/users/:id` (admin) | JSON body |
| `GET /api/meta`                            | –                               |
| `GET /api/overview`                        | `weeks`, `team`                 |
| `GET /api/dora`                            | `weeks`, `team`                 |
| `GET /api/ai`                              | `weeks`, `team`                 |
| `GET /api/git`                             | `weeks`, `team`                 |
| `GET /api/jira`                            | `weeks`, `team`                 |
| `GET /api/sonar`                           | `weeks`, `team`                 |
| `GET /api/helix`                           | `weeks`, `team`                 |
| `GET /api/security`                        | `weeks`, `team`                 |
| `GET /api/dxi`                             | `snapshot`, `team`              |
| `GET /api/snapshots/:id/comments`          | `driver`, `team`                |
| `GET /api/teams`                           | `weeks`                         |
| `GET /api/teams/:id`                       | `weeks`                         |

## Data model

`teams` (with Jira project key), `weekly_metrics` (PRs, deployments, failures, lead/recovery time, time allocation, AI users), `ai_usage` (per tool), `repositories`, `git_weekly` (per repo: commits, PRs, lines changed, review stats, cycle-stage hours), `jira_weekly` (issue flow by type, story points, cycle/lead time, WIP, blocked), `jira_sprints` (committed/added/completed/carried-over points), `sonar_weekly` (per repo: issues, coverage, duplications, debt, ratings, quality gate), `helix_weekly` (per repo: incident inflow/resolved by source and severity, restore hours, change-caused), `helix_incidents` (individual incidents: source, assigned group, supplier, severity, status, business/tech hours), `security_findings` (per repo: Snyk/Semgrep/GHAS critical and high findings with opened/fixed dates), `drivers` (with industry benchmarks), `snapshots`, `snapshot_scores`, `comments`, `data_source`, plus `users` and `sessions` for auth (never dropped by re-seeding). See `server/src/db.js` and [SPEC.md](SPEC.md).

Git and Jira sample data line up with the weekly PR and lead-time figures; the server reseeds automatically if any table is missing. `data_source` records whether the data is sample data or synced from DevLake.

## Real data with Apache DevLake

[Apache DevLake](https://devlake.apache.org) collects GitHub/GitLab/Azure DevOps, CI/CD and Jira data. `npm run sync:devlake` reads DevLake's MySQL domain tables and rebuilds this app's tables, so every dashboard works unchanged. See [SPEC.md §8a](SPEC.md) for the field mapping.

1. Start DevLake locally (needs Docker):

   ```powershell
   Copy-Item devlake\env.example devlake\.env   # then set ENCRYPTION_SECRET in devlake\.env
   npm run devlake:up
   ```

2. Open config-ui at http://localhost:4100. Add your GitHub and Jira connections (and a CI/CD source or webhook for deployments). Create one **project per team**, add repos and boards to it, enable DORA, and run **Collect Data**.
3. Optionally copy `server/devlake-teams.example.json` to `server/devlake-teams.json` to set team names, groups, managers and headcount per project.
4. Sync and restart the app:

   ```powershell
   $env:DEVLAKE_DB_URL='mysql://merico:merico@localhost:3306/lake'
   npm run sync:devlake          # optional: $env:DEVLAKE_PROJECTS='Checkout,Payments'; $env:SYNC_WEEKS='26'
   npm run dev
   ```

The top bar then shows a **DevLake** badge. DevLake has no survey or AI-tool data, so the DXI and AI dashboards are empty after a sync. Re-run the sync to refresh the data, or run `npm run seed` to go back to sample data. DevLake's own Grafana dashboards are at http://localhost:3002. Stop the stack with `npm run devlake:down`.
