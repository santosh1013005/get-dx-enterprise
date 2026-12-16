# DX Enterprise – Developer Productivity Platform

A full-stack engineering intelligence app modelled on the [DX](https://getdx.com) organisation dashboard. It measures developer productivity and experience with the **DX Core 4** framework, **DORA** metrics, the **Developer Experience Index (DXI)**, **AI tool impact**, and **Git** and **Jira** delivery metrics.

The full specification (API contracts, data model, metric formulas, tests) is in [SPEC.md](SPEC.md). Update it in the same change as any behaviour change.

## Stack

| Layer    | Tech                                                                 |
| -------- | -------------------------------------------------------------------- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, React Router  |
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

Tests: `npm test` runs the API integration tests against an in-memory database.

## Features

- **Organization dashboard** (`/dashboard/org`): Core 4 (Speed, Effectiveness, Quality, Impact) with period-over-period deltas and sparklines, throughput trends, DXI versus P50/P75/P90 benchmarks, a sortable team-comparison heatmap, and top improvement opportunities.
- **DORA metrics** (`/dashboard/dora`): deployment frequency, lead time, change failure rate and recovery time, with Elite/High/Medium/Low tiers per team.
- **Developer experience** (`/dashboard/dxi`): quarterly snapshot selector, 14 drivers grouped by Flow state, Feedback loops and Cognitive load, benchmark bars, developer comments per driver, ROI estimate (13 min/dev/week per DXI point), and a team × driver heatmap.
- **AI impact** (`/dashboard/ai`): adoption, weekly active users by tool, time saved, and an adoption-versus-throughput scatter.
- **Git metrics** (`/dashboard/git`): PR cycle time split into coding, pickup, review and deploy stages; PR size; throughput; commits per engineer; review depth; PRs merged without review; large PRs; weekly code activity; plus team and repository tables.
- **Jira metrics** (`/dashboard/jira`): issues resolved, issue cycle and lead time, velocity, sprint say/do ratio, scope creep, carry-over, WIP, blocked work and bug ratio; created-vs-resolved flow, work mix and sprint predictability charts; plus a per-project team table.
- **Teams** (`/teams`, `/teams/:id`): team cards and per-team drill-downs (Core 4, Git and Jira highlights, strengths and opportunities).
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
| `GET /api/dxi`                             | `snapshot`, `team`              |
| `GET /api/snapshots/:id/comments`          | `driver`, `team`                |
| `GET /api/teams`                           | `weeks`                         |
| `GET /api/teams/:id`                       | `weeks`                         |

## Data model

`teams` (with Jira project key), `weekly_metrics` (PRs, deployments, failures, lead/recovery time, time allocation, AI users), `ai_usage` (per tool), `repositories`, `git_weekly` (per repo: commits, PRs, lines changed, review stats, cycle-stage hours), `jira_weekly` (issue flow by type, story points, cycle/lead time, WIP, blocked), `jira_sprints` (committed/added/completed/carried-over points), `drivers` (with industry benchmarks), `snapshots`, `snapshot_scores`, `comments`, plus `users` and `sessions` for auth (never dropped by re-seeding). See `server/src/db.js` and [SPEC.md](SPEC.md).

Git and Jira data are generated sample data that line up with the weekly PR and lead-time figures; the server reseeds automatically if any table is missing.

To connect real data, replace `server/src/seed.js` with ingestion from GitHub, CI/CD, incident and survey tools that writes to the same tables.
