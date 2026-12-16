# Copilot instructions – DX Enterprise

`SPEC.md` is the source of truth for behaviour. Keep it in sync with the code.

When a change touches any of the following, update `SPEC.md` in the same change:

- API endpoints, params, response fields or error codes (`server/src/index.js`, `server/src/service.js`) → §5
- Authentication, sessions, roles or access scoping (`server/src/auth.js`, `teamOf` in `server/src/index.js`, `client/src/lib/auth.tsx`) → §4.3, §5.1, §9
- Schema, `TABLES` or `AUTH_SCHEMA` (`server/src/db.js`) → §6
- Metric formulas (`server/src/service.js`) or definitions (`client/src/lib/metrics.ts`) → §7
- Routes or navigation (`client/src/App.tsx`, `client/src/components/Layout.tsx`) → §4.2
- Seed data shape (`server/src/seed.js`) → §8 and §10
- DevLake sync mapping (`server/src/devlake/*`) → §8a and §10
- Scripts, env vars or Node version (`package.json`, `server/package.json`) → §3
- Tests (`server/test/`) → §10

Then add a row to the **Change log** in `SPEC.md`, bump **Last updated**, and keep `README.md` consistent.

New endpoints or metrics need a test in `server/test/api.test.js`. Validate with `npm test`.
